import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LiveAccessGate } from "./LiveAccessGate";
import type { FinanceSnapshot } from "../../server/domain/finance";

const liveSnapshot: FinanceSnapshot = {
  asOf: new Date().toISOString(),
  source: "investec",
  accounts: [
    { id: "acc-1", name: "Everyday", kind: "cheque", balanceCents: 2_500_000 },
    { id: "acc-2", name: "Emergency fund", kind: "savings", balanceCents: 9_640_000 },
  ],
  transactions: [],
  commitments: [],
  savingsGoal: {
    id: "emergency",
    name: "Emergency fund",
    targetCents: 15_000_000,
    currentCents: 9_640_000,
  },
  budgetCents: 1_000_000,
  notifications: [],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function mockFetch(
  options: {
    sessionStatus?: number;
    loginStatus?: number;
    financeStatus?: number;
  } = {},
): ReturnType<typeof vi.fn> {
  const { sessionStatus = 401, loginStatus = 200, financeStatus = 200 } = options;

  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const method = init?.method ?? (input instanceof Request ? input.method : "GET");
    const url = String(
      typeof input === "string" ? input : input instanceof URL ? input.href : input.url,
    );

    if (url.includes("/api/settings")) {
      if (method === "PUT") {
        const body = JSON.parse(String(init?.body));
        return jsonResponse({ settings: body.settings, isDefault: false });
      }
      return jsonResponse({
        settings: {
          budgetCents: 1_000_000,
          savingsTargetCents: 15_000_000,
          commitments: [
            { id: "rent", label: "Rent", amountCents: 500_000, dueDate: "2026-12-01" },
          ],
        },
        isDefault: true,
      });
    }

    if (url.includes("/api/live/session")) {
      return sessionStatus === 200
        ? jsonResponse({ authenticated: true })
        : jsonResponse({ authenticated: false }, sessionStatus);
    }

    if (url.includes("/api/live/login")) {
      return loginStatus === 200
        ? jsonResponse({ authenticated: true })
        : jsonResponse({ error: { code: "invalid_access" } }, loginStatus);
    }

    if (url.includes("/api/live/logout")) {
      return jsonResponse({ authenticated: false });
    }

    if (url.includes("/api/finance")) {
      return jsonResponse(liveSnapshot, financeStatus);
    }

    return jsonResponse({}, 404);
  });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("LiveAccessGate", () => {
  it("shows the login form when there is no session", async () => {
    vi.stubGlobal("fetch", mockFetch({ sessionStatus: 401 }));

    render(<LiveAccessGate />);

    expect(await screen.findByLabelText("Live access code")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Unlock live data" })).toBeTruthy();
  });

  it("unlocks live data after a valid login", async () => {
    vi.stubGlobal("fetch", mockFetch());

    render(<LiveAccessGate />);
    await screen.findByLabelText("Live access code");

    fireEvent.change(screen.getByLabelText("Live access code"), { target: { value: "test-code" } });
    fireEvent.click(screen.getByRole("button", { name: "Unlock live data" }));

    expect(await screen.findByTestId("screen-overview")).toBeTruthy();
    expect(document.body.textContent).toContain("LIVE");
    expect(screen.getByText("Live session active")).toBeTruthy();
  });

  it("shows a validation error for a rejected login", async () => {
    vi.stubGlobal("fetch", mockFetch({ loginStatus: 401 }));

    render(<LiveAccessGate />);
    await screen.findByLabelText("Live access code");

    fireEvent.change(screen.getByLabelText("Live access code"), { target: { value: "wrong" } });
    fireEvent.click(screen.getByRole("button", { name: "Unlock live data" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid live access code.");
    expect(screen.queryByTestId("screen-overview")).toBeNull();
  });

  it("explains when live access is not configured", async () => {
    vi.stubGlobal("fetch", mockFetch({ sessionStatus: 503 }));

    render(<LiveAccessGate />);

    expect(await screen.findByText("Live access is not configured")).toBeTruthy();
  });

  it("returns to the login form after locking", async () => {
    vi.stubGlobal("fetch", mockFetch());

    render(<LiveAccessGate />);
    await screen.findByLabelText("Live access code");

    fireEvent.change(screen.getByLabelText("Live access code"), { target: { value: "test-code" } });
    fireEvent.click(screen.getByRole("button", { name: "Unlock live data" }));
    await screen.findByTestId("screen-overview");

    fireEvent.click(screen.getByRole("button", { name: "Lock" }));

    expect(await screen.findByLabelText("Live access code")).toBeTruthy();
  });

  it("saves live settings and refreshes the device", async () => {
    vi.stubGlobal("fetch", mockFetch());

    render(<LiveAccessGate />);
    await screen.findByLabelText("Live access code");

    fireEvent.change(screen.getByLabelText("Live access code"), { target: { value: "test-code" } });
    fireEvent.click(screen.getByRole("button", { name: "Unlock live data" }));
    await screen.findByTestId("screen-overview");

    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    const budget = await screen.findByLabelText("Monthly budget (R)");
    expect(budget).toHaveValue("10000.00");

    fireEvent.change(budget, { target: { value: "12500.00" } });
    fireEvent.click(screen.getByRole("button", { name: "Save settings" }));

    expect(await screen.findByText(/Settings saved/)).toBeTruthy();

    const putCall = vi
      .mocked(fetch)
      .mock.calls.find(
        ([input, init]) =>
          init?.method === "PUT" && String(input).includes("/api/settings"),
      );
    expect(putCall).toBeDefined();
    expect(JSON.parse(putCall![1]!.body as string)).toEqual({
      settings: {
        budgetCents: 1_250_000,
        savingsTargetCents: 15_000_000,
        commitments: [
          { id: "rent", label: "Rent", amountCents: 500_000, dueDate: "2026-12-01" },
        ],
      },
    });

    await waitFor(() => {
      const financeCalls = vi
        .mocked(fetch)
        .mock.calls.filter(([input]) =>
          String(input instanceof Request ? input.url : input).includes("/api/finance"),
        );
      expect(financeCalls.length).toBeGreaterThanOrEqual(2);
    });
  });
});

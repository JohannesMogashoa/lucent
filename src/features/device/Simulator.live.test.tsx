import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Simulator } from "./Simulator";
import type { FinanceSnapshot } from "../../server/domain/finance";

const NOW = new Date("2026-12-14T12:00:00.000Z");
const freshAsOf = () => new Date().toISOString();

const liveSnapshot: FinanceSnapshot = {
  asOf: freshAsOf(),
  source: "investec",
  accounts: [
    { id: "acc-1", name: "Everyday", kind: "cheque", balanceCents: 2_500_000 },
    { id: "acc-2", name: "Emergency fund", kind: "savings", balanceCents: 9_640_000 },
  ],
  transactions: [
    {
      id: "t1",
      accountId: "acc-1",
      date: "2026-12-10",
      amountCents: -165_000,
      category: "DirectDebits",
      description: "Car payment",
    },
  ],
  commitments: [{ id: "c1", label: "Car payment", amountCents: 165_000, dueDate: "2026-12-16" }],
  savingsGoal: {
    id: "emergency",
    name: "Emergency fund",
    targetCents: 15_000_000,
    currentCents: 9_640_000,
  },
  budgetCents: 1_000_000,
  notifications: [
    {
      id: "n1",
      severity: "info",
      title: "Spending on track",
      message: "This month is at 66% of budget.",
      createdAt: NOW.toISOString(),
      acknowledged: false,
    },
  ],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function liveFetch(financeResponses: Array<Response | Error> = []) {
  let financeIndex = 0;
  return vi.fn(async (input: RequestInfo | URL) => {
    if (String(input).endsWith("/api/acknowledgements")) {
      return jsonResponse({ notificationIds: [] });
    }
    const next = financeResponses[financeIndex++] ?? jsonResponse(liveSnapshot);
    if (next instanceof Error) throw next;
    return next;
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Simulator live mode", () => {
  it("boots from /api/finance, renders LIVE and hides all demo controls", async () => {
    const fetchMock = liveFetch();
    vi.stubGlobal("fetch", fetchMock);

    render(<Simulator mode="live" bootMs={0} />);

    expect(await screen.findByTestId("screen-overview")).toBeTruthy();
    expect(document.body.textContent).toContain("LIVE");
    expect(screen.queryByTestId("scenario-healthy")).toBeNull();
    expect(screen.queryByTestId("simulate-offline")).toBeNull();
    expect(screen.queryByTestId("reconnect")).toBeNull();
    expect(screen.getByTestId("live-refresh")).toBeDisabled();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/finance",
      expect.objectContaining({ cache: "no-store" }),
    );
    expect(screen.getByTestId("screen-overview")).toHaveAttribute("data-balance-cents", "2500000");
  });

  it("shows OFFLINE with no demo balances when the first live request fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("do-not-leak-123");
      }),
    );

    render(<Simulator mode="live" bootMs={0} />);

    expect(await screen.findByTestId("screen-no-data")).toBeTruthy();
    expect(screen.getByText("OFFLINE")).toBeTruthy();
    expect(document.body.textContent).not.toContain("2500000");
    expect(document.body.textContent).not.toContain("do-not-leak-123");
    expect(document.body.textContent).toContain("Live data is temporarily unavailable.");
  });

  it("refreshes with the main button and keeps last-known data when it fails", async () => {
    const fetchMock = liveFetch([jsonResponse(liveSnapshot), new Error("network down")]);
    vi.stubGlobal("fetch", fetchMock);

    render(<Simulator mode="live" bootMs={0} />);
    await screen.findByTestId("screen-overview");

    fireEvent.click(screen.getByTestId("main-button"));

    expect(await screen.findByText(/CONNECTION LOST/)).toBeTruthy();
    expect(screen.getByTestId("screen-overview")).toHaveAttribute("data-balance-cents", "2500000");
    expect(screen.getByTestId("live-refresh")).toBeEnabled();
  });

  it("recovers after a failed refresh when the next request succeeds", async () => {
    const fetchMock = liveFetch([
      jsonResponse(liveSnapshot),
      new Error("network down"),
      jsonResponse({ ...liveSnapshot, asOf: new Date().toISOString() }),
    ]);
    vi.stubGlobal("fetch", fetchMock);

    render(<Simulator mode="live" bootMs={0} />);
    await screen.findByTestId("screen-overview");

    fireEvent.click(screen.getByTestId("main-button"));
    expect(await screen.findByText(/CONNECTION LOST/)).toBeTruthy();

    fireEvent.click(screen.getByTestId("live-refresh"));

    await waitFor(() => expect(screen.queryByText(/CONNECTION LOST/)).toBeNull());
    expect(screen.getByTestId("screen-overview")).toHaveAttribute("data-balance-cents", "2500000");
  });

  it("marks a stale snapshot as stale instead of presenting it as live", async () => {
    const stale = {
      ...liveSnapshot,
      asOf: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
    };
    vi.stubGlobal("fetch", liveFetch([jsonResponse(stale)]));

    render(<Simulator mode="live" bootMs={0} staleAfterMs={60_000} />);
    await screen.findByTestId("screen-overview");

    expect(await screen.findByText(/DATA STALE/)).toBeTruthy();
    expect(screen.getByTestId("live-refresh")).toBeEnabled();
  });

  it("does not allow demo presets to change live data", async () => {
    vi.stubGlobal("fetch", liveFetch());

    render(<Simulator mode="live" bootMs={0} />);
    await screen.findByTestId("screen-overview");

    expect(screen.queryByTestId("scenario-critical")).toBeNull();
  });
});

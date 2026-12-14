import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Home from "./page";

const liveSnapshot = {
  asOf: "2026-12-14T12:00:00.000Z",
  source: "investec",
  accounts: [{ id: "acc-1", name: "Everyday", kind: "cheque", balanceCents: 2_500_000 }],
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

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.INVESTEC_ENVIRONMENT;
});

describe("home page mode wiring", () => {
  it("defaults to demo with no environment configured", async () => {
    render(<Home />);

    expect(await screen.findByTestId("scenario-healthy")).toBeTruthy();
    expect(screen.getByText(/Demo data/)).toBeTruthy();
    expect(document.body.textContent).toContain("Demo device · simulated data");
  });

  it("switches to live when INVESTEC_ENVIRONMENT=sandbox", async () => {
    process.env.INVESTEC_ENVIRONMENT = "sandbox";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse(liveSnapshot)),
    );

    render(<Home />);

    expect(await screen.findByTestId("screen-overview")).toBeTruthy();
    expect(screen.queryByTestId("scenario-healthy")).toBeNull();
    expect(document.body.textContent).toContain("Investec data");
    expect(document.body.textContent).toContain(
      "Live Investec data · read-only · no money movement",
    );
  });
});

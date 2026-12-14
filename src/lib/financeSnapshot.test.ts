import { describe, expect, it } from "vitest";
import { parseFinanceSnapshot } from "./financeSnapshot";

const now = "2026-12-14T12:00:00.000Z";

function validSnapshot(): Record<string, any> {
  return {
    asOf: now,
    source: "demo",
    accounts: [
      { id: "cheque", name: "Everyday", kind: "cheque", balanceCents: 1_845_000 },
      { id: "savings", name: "Emergency fund", kind: "savings", balanceCents: 9_640_000 },
    ],
    transactions: [
      {
        id: "tx-1",
        accountId: "cheque",
        date: "2026-12-01",
        amountCents: -1_650_00,
        category: "Car payment",
        description: "Car payment",
      },
    ],
    commitments: [
      { id: "commitment-1", label: "Car payment", amountCents: 1_650_00, dueDate: "2026-12-16" },
    ],
    savingsGoal: {
      id: "emergency",
      name: "Emergency fund",
      targetCents: 15_000_000,
      currentCents: 9_640_000,
    },
    budgetCents: 1_000_000,
    notifications: [
      {
        id: "notification-1",
        severity: "info",
        title: "Spending on track",
        message: "This month is at 66% of budget.",
        createdAt: "2026-12-14T10:00:00.000Z",
        acknowledged: false,
      },
    ],
  };
}

describe("financeSnapshotSchema", () => {
  it("parses a valid demo-shaped snapshot", () => {
    const parsed = parseFinanceSnapshot(validSnapshot());

    expect(parsed.source).toBe("demo");
    expect(parsed.accounts).toHaveLength(2);
    expect(parsed.transactions[0]?.amountCents).toBe(-165_000);
    expect(parsed.savingsGoal.currentCents).toBe(9_640_000);
  });

  it("rejects a snapshot without a source", () => {
    const { source: _removed, ...withoutSource } = validSnapshot();

    expect(() => parseFinanceSnapshot(withoutSource)).toThrow();
  });

  it("rejects a non-ISO transaction date", () => {
    const snapshot = validSnapshot() as Record<string, any>;
    snapshot.transactions[0].date = "13/12/2026";

    expect(() => parseFinanceSnapshot(snapshot)).toThrow();
  });

  it("rejects unknown top-level fields (strict)", () => {
    const snapshot = { ...validSnapshot(), unexpected: "value" };

    expect(() => parseFinanceSnapshot(snapshot)).toThrow();
  });

  it("rejects unknown nested account fields", () => {
    const snapshot = validSnapshot() as Record<string, any>;
    snapshot.accounts[0].currency = "ZAR";

    expect(() => parseFinanceSnapshot(snapshot)).toThrow();
  });

  it("rejects a non-positive budget", () => {
    const snapshot = validSnapshot() as Record<string, any>;
    snapshot.budgetCents = 0;

    expect(() => parseFinanceSnapshot(snapshot)).toThrow();
  });

  it("rejects an empty account list", () => {
    const snapshot = validSnapshot() as Record<string, any>;
    snapshot.accounts = [];

    expect(() => parseFinanceSnapshot(snapshot)).toThrow();
  });
});
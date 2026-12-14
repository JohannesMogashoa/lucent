import { describe, expect, it } from "vitest";
import { DEFAULT_THRESHOLDS, evaluateHealth, resolveThresholds } from "./health";
import type { FinanceSnapshot, Transaction } from "./finance";

function tx(id: string, date: string, amountCents: number): Transaction {
  return { id, accountId: "cheque", date, amountCents, category: "Groceries", description: id };
}

function snapshot(
  transactions: Transaction[],
  balanceCents: number,
  budgetCents = 1_000_000,
): FinanceSnapshot {
  return {
    asOf: new Date(2026, 11, 13, 12, 0, 0).toISOString(),
    source: "demo",
    accounts: [
      { id: "cheque", name: "Everyday", kind: "cheque", balanceCents },
      { id: "savings", name: "Savings", kind: "savings", balanceCents: 9_640_000 },
    ],
    transactions,
    commitments: [],
    savingsGoal: { id: "goal", name: "Goal", targetCents: 1, currentCents: 0 },
    budgetCents,
    notifications: [],
  };
}

describe("evaluateHealth", () => {
  it("is healthy below the warning ratio", () => {
    expect(evaluateHealth(snapshot([tx("1", "2026-12-01", -840_000)], 1_845_000))).toBe("healthy");
  });

  it("warns at exactly the warning ratio", () => {
    expect(evaluateHealth(snapshot([tx("1", "2026-12-01", -850_000)], 1_845_000))).toBe("warning");
  });

  it("makes critical balance precede warning", () => {
    expect(evaluateHealth(snapshot([tx("1", "2026-12-01", -900_000)], 100_000))).toBe("critical");
  });

  it("treats R 2,500.00 as healthy and R 2,499.99 as critical", () => {
    expect(evaluateHealth(snapshot([], 250_000))).toBe("healthy");
    expect(evaluateHealth(snapshot([], 249_999))).toBe("critical");
  });

  it("is unknown without a cheque account", () => {
    const withoutCheque = snapshot([], 1_845_000);
    withoutCheque.accounts = [
      { id: "savings", name: "Savings", kind: "savings", balanceCents: 9_640_000 },
    ];
    expect(evaluateHealth(withoutCheque)).toBe("unknown");
  });

  it("is unknown with a zero budget", () => {
    expect(evaluateHealth(snapshot([], 1_845_000, 0))).toBe("unknown");
  });
});

it("resolves partial overrides over the defaults", () => {
  expect(resolveThresholds({ warningBudgetRatio: 0.5 })).toEqual({
    warningBudgetRatio: 0.5,
    criticalBalanceCents: DEFAULT_THRESHOLDS.criticalBalanceCents,
  });
});

it("uses custom thresholds when evaluating health", () => {
  expect(
    evaluateHealth(
      snapshot([tx("1", "2026-12-01", -840_000)], 1_845_000),
      resolveThresholds({ warningBudgetRatio: 0.5 }),
    ),
  ).toBe("warning");
});

it("rejects invalid thresholds", () => {
  expect(() => resolveThresholds({ warningBudgetRatio: 1.5 })).toThrow(RangeError);
  expect(() => resolveThresholds({ warningBudgetRatio: -0.1 })).toThrow(RangeError);
  expect(() => resolveThresholds({ criticalBalanceCents: -1 })).toThrow(RangeError);
  expect(() => resolveThresholds({ warningBudgetRatio: Number.NaN })).toThrow(RangeError);
});

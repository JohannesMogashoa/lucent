import { describe, expect, it } from "vitest";
import { calculateFinancials } from "./calculations";
import type { FinanceSnapshot, Transaction } from "./finance";

const now = new Date(2026, 11, 13, 12, 0, 0); // 2026-12-13 local

function tx(id: string, date: string, amountCents: number, category = "Groceries"): Transaction {
  return {
    id,
    accountId: "cheque",
    date,
    amountCents,
    category,
    description: id,
  };
}

function snapshot(overrides: Partial<FinanceSnapshot> = {}): FinanceSnapshot {
  return {
    asOf: now.toISOString(),
    source: "demo",
    accounts: [
      { id: "cheque", name: "Everyday", kind: "cheque", balanceCents: 1_845_000 },
      { id: "savings", name: "Emergency fund", kind: "savings", balanceCents: 9_640_000 },
    ],
    transactions: [
      tx("groceries", "2026-12-01", -840_000),
      tx("rent", "2026-12-05", -1_250_000, "Rent"),
      tx("savings-transfer", "2026-12-10", -300_000, "Savings transfer"),
      tx("salary", "2026-12-01", 4_500_000, "Salary"),
    ],
    commitments: [
      { id: "car", label: "Car payment", amountCents: 165_000, dueDate: "2026-12-15" },
      { id: "water", label: "Water", amountCents: 62_000, dueDate: "2026-12-20" },
      { id: "insurance", label: "Home insurance", amountCents: 84_000, dueDate: "2026-12-28" },
      { id: "rent-commitment", label: "Rent", amountCents: 1_250_000, dueDate: "2027-01-01" },
    ],
    savingsGoal: {
      id: "emergency",
      name: "Emergency fund",
      targetCents: 15_000_000,
      currentCents: 9_640_000,
    },
    budgetCents: 1_000_000,
    notifications: [],
    ...overrides,
  };
}

describe("calculateFinancials edges", () => {
  it("limits upcoming commitments to the horizon and includes overdue items first", () => {
    const withOverdue = snapshot({
      commitments: [
        ...snapshot().commitments,
        { id: "overdue", label: "Overdue", amountCents: 10_000, dueDate: "2026-12-12" },
      ],
    });

    const horizon7 = calculateFinancials(withOverdue, now, { upcomingHorizonDays: 7 });
    expect(horizon7.upcoming.map((entry) => entry.commitment.id)).toEqual([
      "overdue",
      "car",
      "water",
    ]);
    expect(horizon7.nextCommitment?.commitment.id).toBe("overdue");
    expect(horizon7.upcoming.every((entry) => entry.daysUntil <= 7)).toBe(true);

    const horizon30 = calculateFinancials(withOverdue, now);
    expect(horizon30.upcoming).toHaveLength(5);
  });

  it("reports savings milestones and handles zero targets safely", () => {
    const halfway = calculateFinancials(
      snapshot({
        savingsGoal: { id: "g", name: "G", targetCents: 15_000_000, currentCents: 7_500_000 },
      }),
      now,
    );
    expect(halfway.savings.percent).toBe(50);
    expect(halfway.savings.milestone).toEqual({ percent: 50, label: "Halfway" });

    const complete = calculateFinancials(
      snapshot({
        savingsGoal: { id: "g", name: "G", targetCents: 15_000_000, currentCents: 15_000_000 },
      }),
      now,
    );
    expect(complete.savings.milestone).toEqual({ percent: 100, label: "Complete" });

    const zero = calculateFinancials(
      snapshot({ savingsGoal: { id: "g", name: "G", targetCents: 0, currentCents: 0 } }),
      now,
    );
    expect(zero.savings.percent).toBe(0);
    expect(zero.savings.milestone).toBeNull();
  });

  it("is deterministic for the same now and options", () => {
    expect(calculateFinancials(snapshot(), now)).toEqual(calculateFinancials(snapshot(), now));
  });
});

import { describe, expect, it } from "vitest";
import { summariseMonth, type Transaction } from "./finance";

const now = new Date(2026, 11, 13, 12, 0, 0);

function tx(overrides: Partial<Transaction> & { id: string; amountCents: number }): Transaction {
  return {
    accountId: "cheque",
    date: "2026-12-01",
    category: "Groceries",
    description: "Test",
    ...overrides,
  };
}

describe("summariseMonth", () => {
  it("sums current-month debits and excludes credits", () => {
    const summary = summariseMonth(
      [
        tx({ id: "1", amountCents: -1000, category: "Groceries" }),
        tx({ id: "2", amountCents: -2500, category: "Transport" }),
        tx({ id: "3", amountCents: 50000, category: "Salary" }),
      ],
      now,
    );
    expect(summary.spentCents).toBe(3500);
    expect(summary.incomeCents).toBe(50000);
    expect(summary.categories).toEqual([
      { category: "Transport", spentCents: 2500 },
      { category: "Groceries", spentCents: 1000 },
    ]);
  });

  it("excludes rent and savings transfers from spending", () => {
    const summary = summariseMonth(
      [
        tx({ id: "1", amountCents: -1_250_000, category: "Rent" }),
        tx({ id: "2", amountCents: -300_000, category: "Savings transfer" }),
        tx({ id: "3", amountCents: -5000, category: "Groceries" }),
      ],
      now,
    );
    expect(summary.spentCents).toBe(5000);
    expect(summary.categories).toEqual([{ category: "Groceries", spentCents: 5000 }]);
  });

  it("only includes the current calendar month", () => {
    const summary = summariseMonth(
      [
        tx({ id: "1", amountCents: -1000, date: "2026-11-30" }),
        tx({ id: "2", amountCents: -2000, date: "2026-12-02" }),
        tx({ id: "3", amountCents: -3000, date: "2027-01-01" }),
      ],
      now,
    );
    expect(summary.spentCents).toBe(2000);
  });

  it("sorts categories descending and ties alphabetically", () => {
    const summary = summariseMonth(
      [
        tx({ id: "1", amountCents: -1000, category: "Zeta" }),
        tx({ id: "2", amountCents: -1000, category: "Alpha" }),
        tx({ id: "3", amountCents: -3000, category: "Mid" }),
      ],
      now,
    );
    expect(summary.categories.map((category) => category.category)).toEqual([
      "Mid",
      "Alpha",
      "Zeta",
    ]);
  });
});

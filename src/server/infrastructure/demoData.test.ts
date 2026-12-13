import { describe, expect, it } from "vitest";
import { summariseMonth } from "../domain/finance";
import { createDemoSnapshot, type DemoPresetId } from "./demoData";
import { createDemoProvider } from "./demoProvider";

const now = new Date(2026, 11, 13, 21, 0, 0);

const ymd = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;

const PRESETS: DemoPresetId[] = [
  "healthy",
  "warning",
  "critical",
  "upcoming-debit",
  "savings-milestone",
];

describe("demo data", () => {
  it.each(PRESETS)("builds a complete %s snapshot", (preset) => {
    const snapshot = createDemoSnapshot(now, preset);
    expect(snapshot.accounts).toHaveLength(2);
    expect(snapshot.accounts.find((account) => account.kind === "cheque")?.balanceCents).toBe(
      preset === "critical" ? 125_000 : 1_845_000,
    );
    expect(snapshot.budgetCents).toBe(1_000_000);
    expect(snapshot.commitments).toHaveLength(preset === "upcoming-debit" ? 5 : 4);
    expect(snapshot.notifications).toHaveLength(3);
    expect(new Set(snapshot.notifications.map((notification) => notification.id)).size).toBe(3);
  });

  it("produces the expected spending totals", () => {
    expect(summariseMonth(createDemoSnapshot(now, "healthy").transactions, now).spentCents).toBe(
      658_040,
    );
    expect(summariseMonth(createDemoSnapshot(now, "warning").transactions, now).spentCents).toBe(
      870_000,
    );
    expect(summariseMonth(createDemoSnapshot(now, "critical").transactions, now).spentCents).toBe(
      658_040,
    );
  });

  it("keeps the warning band below the full budget", () => {
    const warning = summariseMonth(createDemoSnapshot(now, "warning").transactions, now);
    expect(warning.spentCents / 1_000_000).toBeGreaterThanOrEqual(0.85);
    expect(warning.spentCents / 1_000_000).toBeLessThan(1);
  });

  it("gives upcoming-debit a due-soon commitment and warning reminder", () => {
    const snapshot = createDemoSnapshot(now, "upcoming-debit");
    const schoolFees = snapshot.commitments.find((c) => c.label === "School fees");
    expect(schoolFees).toBeDefined();
    expect(schoolFees?.dueDate).toBe(ymd(new Date(2026, 11, 14)));
    expect(
      snapshot.notifications.some(
        (n) => n.severity === "warning" && n.title.includes("School fees"),
      ),
    ).toBe(true);
  });

  it("gives savings-milestone a 75% goal and a milestone notification", () => {
    const snapshot = createDemoSnapshot(now, "savings-milestone");
    expect(snapshot.savingsGoal.currentCents).toBe(112_500_000);
    expect(snapshot.savingsGoal.targetCents).toBe(15_000_000 * 10);
    expect(
      snapshot.notifications.some((n) => n.title.includes("75%") && n.severity === "info"),
    ).toBe(true);
  });

  it("is deterministic for a fixed seed", () => {
    expect(createDemoSnapshot(now, "healthy", { seed: 42 })).toEqual(
      createDemoSnapshot(now, "healthy", { seed: 42 }),
    );
  });

  it("preserves totals while changing seeded transaction details", () => {
    const a = createDemoSnapshot(now, "healthy", { seed: 1 });
    const b = createDemoSnapshot(now, "healthy", { seed: 2 });
    expect(summariseMonth(a.transactions, now).spentCents).toBe(
      summariseMonth(b.transactions, now).spentCents,
    );
    expect(a.transactions.map((t) => t.id)).not.toEqual(b.transactions.map((t) => t.id));
  });

  it("keeps new-preset key facts under a custom seed", () => {
    const savings = createDemoSnapshot(now, "savings-milestone", { seed: 7 });
    expect(savings.savingsGoal.currentCents).toBe(112_500_000);
    const upcoming = createDemoSnapshot(now, "upcoming-debit", { seed: 7 });
    expect(upcoming.commitments.some((c) => c.label === "School fees")).toBe(true);
  });

  it("uses the default seed for split transactions when none is given", () => {
    expect(createDemoSnapshot(now, "healthy")).toEqual(
      createDemoSnapshot(now, "healthy", { seed: 20_261_213 }),
    );
  });

  it("is deterministic for a fixed now", () => {
    expect(createDemoSnapshot(new Date(now.getTime()), "warning")).toEqual(
      createDemoSnapshot(now, "warning"),
    );
  });

  it("forwards snapshot options through the provider", async () => {
    const snapshot = await createDemoProvider("savings-milestone", { seed: 7 }).getSnapshot(now);
    expect(snapshot).toEqual(createDemoSnapshot(now, "savings-milestone", { seed: 7 }));
  });

  it("resolves a demo snapshot through the provider", async () => {
    const snapshot = await createDemoProvider("critical").getSnapshot(now);
    expect(snapshot.accounts.find((account) => account.kind === "cheque")?.balanceCents).toBe(
      125_000,
    );
    expect(snapshot.asOf).toBe(now.toISOString());
  });

  it("includes current-month dates and excludes rent/savings from spending", () => {
    const snapshot = createDemoSnapshot(now, "healthy");
    expect(
      snapshot.transactions.every((transaction) => transaction.date.startsWith("2026-12")),
    ).toBe(true);
    const summary = summariseMonth(snapshot.transactions, now);
    expect(summary.categories.some((category) => category.category === "Rent")).toBe(false);
    expect(summary.categories.some((category) => category.category === "Savings transfer")).toBe(
      false,
    );
    expect(summary.incomeCents).toBe(4_500_000);
  });

  it("uses local due dates and unique notification ids", () => {
    const snapshot = createDemoSnapshot(now, "warning");
    expect(snapshot.commitments.map((commitment) => commitment.dueDate)).toEqual([
      ymd(new Date(2026, 11, 15)),
      ymd(new Date(2026, 11, 20)),
      ymd(new Date(2026, 11, 28)),
      ymd(new Date(2027, 0, 1)),
    ]);
    expect(new Set(snapshot.notifications.map((notification) => notification.id)).size).toBe(3);
  });
});

import { describe, expect, it } from "vitest";
import { summariseMonth } from "../domain/finance";
import { createDemoSnapshot, type DemoPresetId } from "./demoData";
import { createDemoProvider } from "./demoProvider";

const now = new Date(2026, 11, 13, 21, 0, 0);

const ymd = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;

const PRESETS: DemoPresetId[] = ["healthy", "warning", "critical"];

describe("demo data", () => {
  it.each(PRESETS)("builds a complete %s snapshot", (preset) => {
    const snapshot = createDemoSnapshot(now, preset);
    expect(snapshot.accounts).toHaveLength(2);
    expect(snapshot.accounts.find((account) => account.kind === "cheque")?.balanceCents).toBe(
      preset === "critical" ? 125_000 : 1_845_000,
    );
    expect(snapshot.budgetCents).toBe(1_000_000);
    expect(snapshot.commitments).toHaveLength(4);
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

  it("is deterministic for a fixed now", () => {
    expect(createDemoSnapshot(new Date(now.getTime()), "warning")).toEqual(
      createDemoSnapshot(now, "warning"),
    );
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

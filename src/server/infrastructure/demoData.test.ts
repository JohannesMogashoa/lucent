import { describe, expect, it } from "vitest";
import { createDemoSnapshot, type DemoPresetId } from "./demoData";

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
    expect(snapshot.transactions).toEqual([]);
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

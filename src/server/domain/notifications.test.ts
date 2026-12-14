import { describe, expect, it } from "vitest";
import { formatZar } from "../../lib/format";
import { deriveNotifications } from "./notifications";
import { createDemoSnapshot } from "../infrastructure/demoData";
import { resolveThresholds } from "../domain/health";
import type { FinanceSnapshot } from "./finance";

const NOW = new Date(2026, 11, 14, 12, 0, 0);
const thresholds = resolveThresholds({});

describe("deriveNotifications", () => {
  it("raises a critical notification when the cheque balance is below the critical threshold", () => {
    const notifications = deriveNotifications(createDemoSnapshot(NOW, "critical"), thresholds);

    expect(notifications[0]).toMatchObject({
      id: "notification-low-balance",
      severity: "critical",
      title: "Low available balance",
    });
    expect(notifications[0]?.message).toContain(formatZar(125_000));
  });

  it("raises a budget warning at 87% of budget", () => {
    const notifications = deriveNotifications(createDemoSnapshot(NOW, "warning"), thresholds);
    const budget = notifications.find((notification) => notification.id === "notification-budget");

    expect(budget).toMatchObject({ severity: "warning", title: "Budget at 87%" });
    expect(budget?.message).toContain(formatZar(1_000_000));
  });

  it("raises a savings milestone at 75% progress", () => {
    const notifications = deriveNotifications(
      createDemoSnapshot(NOW, "savings-milestone"),
      thresholds,
    );
    const milestone = notifications.find(
      (notification) => notification.id === "notification-savings",
    );

    expect(milestone).toMatchObject({ severity: "info", title: "Savings milestone: 75%" });
  });

  it("reports spending on track for a healthy position below the savings milestone", () => {
    const notifications = deriveNotifications(createDemoSnapshot(NOW, "healthy"), thresholds);
    const onTrack = notifications.find(
      (notification) => notification.id === "notification-on-track",
    );

    expect(onTrack).toMatchObject({ severity: "info", title: "Spending on track" });
    expect(onTrack?.message).toContain("66%");
  });

  it("includes an upcoming commitment reminder within three days", () => {
    const notifications = deriveNotifications(createDemoSnapshot(NOW, "healthy"), thresholds);
    const upcoming = notifications.find(
      (notification) => notification.id === "notification-upcoming",
    );

    expect(upcoming).toMatchObject({ severity: "info", title: "Car payment due soon" });
    expect(upcoming?.message).toContain("in 2 days");
  });

  it("orders notifications by severity and caps the list at four", () => {
    const critical = createDemoSnapshot(NOW, "critical");
    // Force every rule to fire: critical balance, 87% budget, upcoming bill, 75% savings.
    const snapshot = {
      ...critical,
      budgetCents: 1_000_000,
      transactions: [
        ...critical.transactions.map((transaction) =>
          transaction.amountCents < 0 ? { ...transaction, amountCents: -870_000 } : transaction,
        ),
      ],
      savingsGoal: { ...critical.savingsGoal, currentCents: 112_500_000, targetCents: 150_000_000 },
    };

    const notifications = deriveNotifications(snapshot, thresholds);

    expect(notifications).toHaveLength(4);
    const rank = { critical: 0, warning: 1, info: 2 } as const;
    const ranks = notifications.map((notification) => rank[notification.severity]);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    expect(notifications.map((notification) => notification.id)).not.toContain(
      "notification-on-track",
    );
  });

  it("is deterministic for the same input", () => {
    const first = deriveNotifications(createDemoSnapshot(NOW, "warning"), thresholds);
    const second = deriveNotifications(createDemoSnapshot(NOW, "warning"), thresholds);

    expect(second).toEqual(first);
  });

  it("never includes account numbers or raw payload fields", () => {
    const base = createDemoSnapshot(NOW, "critical");
    const sentinel = "SENTINEL-ACCOUNT-0001";
    const snapshot: FinanceSnapshot = {
      ...base,
      accounts: base.accounts.map((account) =>
        account.kind === "cheque" ? { ...account, id: sentinel } : account,
      ),
    };
    const notifications = deriveNotifications(snapshot, thresholds);
    const serialized = JSON.stringify(notifications);

    expect(serialized).not.toMatch(/accountId/i);
    expect(serialized).not.toMatch(/token/i);
    expect(serialized).not.toContain(sentinel);
  });

  it("produces no critical notification when the cheque balance is healthy", () => {
    const notifications = deriveNotifications(createDemoSnapshot(NOW, "healthy"), thresholds);

    expect(notifications.some((notification) => notification.severity === "critical")).toBe(false);
  });
});

// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyAcknowledgedNotifications,
  loadAcknowledgedIds,
  saveAcknowledgedIds,
} from "./acknowledgements";
import type { FinanceSnapshot } from "../server/domain/finance";

const snapshot: FinanceSnapshot = {
  asOf: "2026-12-14T12:00:00.000Z",
  source: "investec",
  accounts: [{ id: "acc-1", name: "Everyday", kind: "cheque", balanceCents: 1_845_000 }],
  transactions: [],
  commitments: [],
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
      severity: "warning",
      title: "Low available balance",
      message: "Available balance is below the critical threshold.",
      createdAt: "2026-12-14T10:00:00.000Z",
      acknowledged: false,
    },
    {
      id: "n2",
      severity: "info",
      title: "Spending on track",
      message: "This month is within budget.",
      createdAt: "2026-12-14T09:00:00.000Z",
      acknowledged: false,
    },
  ],
};

beforeEach(() => {
  localStorage.clear();
});

describe("acknowledgement storage", () => {
  it("round-trips acknowledged IDs", () => {
    saveAcknowledgedIds(["n1", "n2"]);

    expect([...loadAcknowledgedIds()].sort()).toEqual(["n1", "n2"]);
  });

  it("tolerates corrupt or malformed storage", () => {
    localStorage.setItem("lucent.acknowledged_notifications.v1", "{not json");
    expect(loadAcknowledgedIds().size).toBe(0);

    localStorage.setItem("lucent.acknowledged_notifications.v1", JSON.stringify([1, null, "n1"]));
    expect([...loadAcknowledgedIds()]).toEqual(["n1"]);
  });

  it("does not throw when storage is unavailable", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });

    expect(() => saveAcknowledgedIds(["n1"])).not.toThrow();
    setItem.mockRestore();
  });

  it("keeps the most recent IDs bounded", () => {
    saveAcknowledgedIds(Array.from({ length: 250 }, (_, index) => `n${index}`));

    const stored = JSON.parse(localStorage.getItem("lucent.acknowledged_notifications.v1") ?? "[]");
    expect(stored).toHaveLength(200);
    expect(stored.at(-1)).toBe("n249");
  });
});

describe("applying acknowledgements", () => {
  it("marks matching notifications acknowledged and preserves the rest", () => {
    const merged = applyAcknowledgedNotifications(snapshot, ["n1"]);

    expect(
      merged.notifications.find((notification) => notification.id === "n1")?.acknowledged,
    ).toBe(true);
    expect(
      merged.notifications.find((notification) => notification.id === "n2")?.acknowledged,
    ).toBe(false);
    expect(merged.accounts).toEqual(snapshot.accounts);
  });

  it("returns the same object when nothing matches", () => {
    expect(applyAcknowledgedNotifications(snapshot, ["unknown"])).toBe(snapshot);
  });
});

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { FinanceProvider } from "../../server/infrastructure/financeProvider";
import type { FinanceSnapshot, Notification } from "../../server/domain/finance";
import { useSimulator } from "./useSimulator";

function makeSnapshot(notifications: Notification[]): FinanceSnapshot {
  return {
    asOf: new Date().toISOString(),
    source: "demo",
    accounts: [{ id: "acc-1", name: "Everyday", kind: "cheque", balanceCents: 2_500_000 }],
    transactions: [],
    commitments: [],
    savingsGoal: {
      id: "savings",
      name: "Savings",
      targetCents: 15_000_000,
      currentCents: 9_640_000,
    },
    budgetCents: 1_000_000,
    notifications,
  };
}

function warning(id: string): Notification {
  return {
    id,
    severity: "warning",
    title: "Warning",
    message: "A warning notification.",
    createdAt: new Date().toISOString(),
    acknowledged: false,
  };
}

function Harness({ provider }: { provider: FinanceProvider }) {
  const { state, refresh, send } = useSimulator({ provider, bootMs: 0 });
  const activeIds = state.finance.notifications
    .filter((notification) => !notification.acknowledged)
    .map((notification) => notification.id)
    .join(",");

  return (
    <div>
      <span data-testid="phase">{state.device.phase}</span>
      <span data-testid="active">{activeIds}</span>
      <button onClick={() => send({ type: "ALERT_ACKNOWLEDGED", notificationId: "n1" })}>
        ack n1
      </button>
      <button onClick={refresh}>refresh</button>
    </div>
  );
}

function sequenceProvider(snapshots: FinanceSnapshot[]): FinanceProvider {
  let index = 0;
  return {
    async getSnapshot() {
      const snapshot = snapshots[Math.min(index, snapshots.length - 1)];
      index += 1;
      return snapshot;
    },
  };
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("persistent acknowledgements", () => {
  it("keeps an acknowledged notification acknowledged after a remount and refresh", async () => {
    const first = makeSnapshot([warning("n1")]);
    const second = makeSnapshot([warning("n1"), warning("n3")]);

    const { unmount } = render(<Harness provider={sequenceProvider([first])} />);
    await waitFor(() => expect(screen.getByTestId("active")).toHaveTextContent("n1"));

    fireEvent.click(screen.getByRole("button", { name: "ack n1" }));
    await waitFor(() => expect(screen.getByTestId("active")).toHaveTextContent(""));
    expect(localStorage.getItem("lucent.acknowledged_notifications.v1")).toContain("n1");

    unmount();

    render(<Harness provider={sequenceProvider([second])} />);
    await waitFor(() => expect(screen.getByTestId("active")).toHaveTextContent("n3"));
    expect(screen.getByTestId("active")).not.toHaveTextContent("n1");
  });
});

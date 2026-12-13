import type { SimulatorState } from "../../../server/domain/device";
import { summariseMonth } from "../../../server/domain/finance";
import { formatDeviceTime, formatZarDevice } from "../../../lib/format";
import styles from "../device.module.css";

export function Overview({ state }: { state: SimulatorState }) {
  const cheque = state.finance.accounts.find((account) => account.kind === "cheque");
  const summary = summariseMonth(state.finance.transactions, new Date(state.finance.asOf));
  const next = [...state.finance.commitments].sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = next
    ? Math.max(
        0,
        Math.round((new Date(`${next.dueDate}T00:00:00`).getTime() - today.getTime()) / 86_400_000),
      )
    : 0;

  return (
    <div
      className={styles.screenInner}
      data-testid="screen-overview"
      data-balance-cents={cheque?.balanceCents ?? 0}
    >
      <span className={styles.eyebrow}>Overview</span>
      <span className={styles.health}>{state.health.toUpperCase()}</span>
      <span className={styles.value}>{formatZarDevice(cheque?.balanceCents ?? 0)}</span>
      <span className={styles.meta}>Available on cheque</span>
      <span className={styles.meta}>
        Spent {formatZarDevice(summary.spentCents)} of {formatZarDevice(state.finance.budgetCents)}
      </span>
      {next ? (
        <span className={styles.meta}>
          Next: {next.label} · {formatZarDevice(next.amountCents)} · IN {days} D
        </span>
      ) : null}
      <span className={styles.meta}>
        DEMO · {formatDeviceTime(state.device.lastUpdatedAt ?? state.finance.asOf)}
      </span>
    </div>
  );
}

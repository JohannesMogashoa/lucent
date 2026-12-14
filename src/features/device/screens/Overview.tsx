import type { SimulatorState } from "../../../server/domain/device";
import { calculateFinancials } from "../../../server/domain/calculations";
import { formatDeviceTime, formatZarDevice } from "../../../lib/format";
import styles from "../device.module.css";

export function Overview({ state }: { state: SimulatorState }) {
  const cheque = state.finance.accounts.find((account) => account.kind === "cheque");
  const calculations = calculateFinancials(state.finance, new Date(state.finance.asOf), {
    upcomingHorizonDays: 30,
  });
  const next = calculations.nextCommitment;

  return (
    <div
      className={styles.screenInner}
      data-testid="screen-overview"
      data-balance-cents={cheque?.balanceCents ?? 0}
      data-budget-spent-cents={calculations.budget.spentCents}
      data-budget-percent={calculations.budget.percent}
      data-budget-remaining-cents={calculations.budget.remainingCents}
      data-next-commitment={next?.commitment.id ?? undefined}
      data-next-commitment-days={next?.daysUntil ?? undefined}
    >
      <span className={styles.eyebrow}>Overview</span>
      <span className={styles.health}>{state.health.toUpperCase()}</span>
      <span className={styles.value}>{formatZarDevice(cheque?.balanceCents ?? 0)}</span>
      <span className={styles.meta}>Available on cheque</span>
      <span className={styles.meta}>
        {`Spent ${formatZarDevice(calculations.budget.spentCents)} of ${formatZarDevice(
          calculations.budget.budgetCents,
        )}`}
      </span>
      {next ? (
        <span className={styles.meta}>
          {`Next: ${next.commitment.label} · ${formatZarDevice(
            next.commitment.amountCents,
          )} · IN ${Math.max(0, next.daysUntil)} D`}
        </span>
      ) : null}
      <span className={styles.meta}>
        {state.finance.source === "demo" ? "DEMO" : "LIVE"} ·{" "}
        {formatDeviceTime(state.device.lastUpdatedAt ?? state.finance.asOf)}
      </span>
    </div>
  );
}

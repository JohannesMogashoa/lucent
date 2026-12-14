import type { SimulatorState } from "../../../server/domain/device";
import { calculateFinancials } from "../../../server/domain/calculations";
import { formatDeviceTime, formatZarDevice } from "../../../lib/format";
import styles from "../device.module.css";

export function Savings({ state }: { state: SimulatorState }) {
  const calculations = calculateFinancials(state.finance, new Date(state.finance.asOf), {
    upcomingHorizonDays: 30,
  });
  const savings = calculations.savings;
  const milestone = savings.milestone ? ` · ${savings.milestone.label}` : "";

  return (
    <div
      className={styles.screenInner}
      data-testid="screen-savings"
      data-progress-cents={savings.currentCents}
      data-progress-percent={savings.percent}
      data-milestone={savings.milestone?.label ?? ""}
    >
      <span className={styles.eyebrow}>Savings</span>
      <span className={styles.value}>{formatZarDevice(savings.currentCents)}</span>
      <span className={styles.meta}>
        of {formatZarDevice(savings.targetCents)} · {savings.percent}%
      </span>
      <div className={styles.bar}>
        <span style={{ width: `${savings.percent}%` }} />
      </div>
      <span className={styles.meta}>
        {`${formatZarDevice(savings.remainingCents)} to go · ${savings.percent}%${milestone}`}
      </span>
      <span className={styles.meta}>
        {state.finance.source === "demo" ? "DEMO" : "LIVE"} ·{" "}
        {formatDeviceTime(state.device.lastUpdatedAt ?? state.finance.asOf)}
      </span>
    </div>
  );
}

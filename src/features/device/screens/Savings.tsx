import type { SimulatorState } from "../../../server/domain/device";
import { formatDeviceTime, formatZarDevice } from "../../../lib/format";
import styles from "../device.module.css";

export function Savings({ state }: { state: SimulatorState }) {
  const goal = state.finance.savingsGoal;
  const percent = Math.min(100, Math.round((goal.currentCents / goal.targetCents) * 100));

  return (
    <div
      className={styles.screenInner}
      data-testid="screen-savings"
      data-progress-cents={goal.currentCents}
    >
      <span className={styles.eyebrow}>Savings</span>
      <span className={styles.value}>{formatZarDevice(goal.currentCents)}</span>
      <span className={styles.meta}>
        of {formatZarDevice(goal.targetCents)} · {percent}%
      </span>
      <div className={styles.bar}>
        <span style={{ width: `${percent}%` }} />
      </div>
      <span className={styles.meta}>
        {formatZarDevice(goal.targetCents - goal.currentCents)} to go · {percent}%
      </span>
      <span className={styles.meta}>
        DEMO · {formatDeviceTime(state.device.lastUpdatedAt ?? state.finance.asOf)}
      </span>
    </div>
  );
}

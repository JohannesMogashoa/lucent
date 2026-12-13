import type { SimulatorState } from "../../../server/domain/device";
import { summariseMonth } from "../../../server/domain/finance";
import { formatDeviceTime, formatZarDevice } from "../../../lib/format";
import styles from "../device.module.css";

export function Spending({ state }: { state: SimulatorState }) {
  const summary = summariseMonth(state.finance.transactions, new Date(state.finance.asOf));
  const ratio = Math.min(100, Math.round((summary.spentCents / state.finance.budgetCents) * 100));
  const topCategories = summary.categories.slice(0, 3);

  return (
    <div
      className={styles.screenInner}
      data-testid="screen-spending"
      data-spent-cents={summary.spentCents}
    >
      <span className={styles.eyebrow}>Spending</span>
      <span className={styles.value}>{formatZarDevice(summary.spentCents)}</span>
      <span className={styles.meta}>
        of {formatZarDevice(state.finance.budgetCents)} · {ratio}%
      </span>
      <div className={styles.bar}>
        <span style={{ width: `${ratio}%` }} />
      </div>
      {topCategories.map((category) => (
        <div className={styles.row} key={category.category}>
          <span>{category.category}</span>
          <span>{formatZarDevice(category.spentCents)}</span>
        </div>
      ))}
      <span className={styles.meta}>
        DEMO · {formatDeviceTime(state.device.lastUpdatedAt ?? state.finance.asOf)}
      </span>
    </div>
  );
}

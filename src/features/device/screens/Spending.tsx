import type { SimulatorState } from "../../../server/domain/device";
import { calculateFinancials } from "../../../server/domain/calculations";
import { summariseMonth } from "../../../server/domain/finance";
import { formatDeviceTime, formatZarDevice } from "../../../lib/format";
import styles from "../device.module.css";

export function Spending({ state }: { state: SimulatorState }) {
  const now = new Date(state.finance.asOf);
  const calculations = calculateFinancials(state.finance, now, { upcomingHorizonDays: 30 });
  // The calculation owns the budget totals; the category breakdown is separate.
  const topCategories = summariseMonth(state.finance.transactions, now).categories.slice(0, 3);
  const budget = calculations.budget;

  return (
    <div
      className={styles.screenInner}
      data-testid="screen-spending"
      data-spent-cents={budget.spentCents}
      data-budget-remaining-cents={budget.remainingCents}
      data-budget-percent={budget.percent}
      data-over-budget={budget.remainingCents < 0 ? "true" : undefined}
    >
      <span className={styles.eyebrow}>Spending</span>
      <span className={styles.value}>{formatZarDevice(budget.spentCents)}</span>
      <span className={styles.meta}>
        of {formatZarDevice(budget.budgetCents)} · {budget.percent}%
      </span>
      <div className={styles.bar}>
        <span style={{ width: `${budget.percent}%` }} />
      </div>
      {topCategories.map((category) => (
        <div className={styles.row} key={category.category}>
          <span>{category.category}</span>
          <span>{formatZarDevice(category.spentCents)}</span>
        </div>
      ))}
      <span className={styles.meta}>
        {state.finance.source === "demo" ? "DEMO" : "LIVE"} ·{" "}
        {formatDeviceTime(state.device.lastUpdatedAt ?? state.finance.asOf)}
      </span>
    </div>
  );
}

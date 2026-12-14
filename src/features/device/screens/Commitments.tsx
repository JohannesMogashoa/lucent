import type { SimulatorState } from "../../../server/domain/device";
import { formatDeviceTime, formatShortDate, formatZarDevice } from "../../../lib/format";
import styles from "../device.module.css";

function daysUntil(dueDate: string): number {
  const due = new Date(`${dueDate}T00:00:00`).getTime();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((due - today.getTime()) / 86_400_000));
}

export function Commitments({ state }: { state: SimulatorState }) {
  const commitments = [...state.finance.commitments]
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 4);

  return (
    <div className={styles.screenInner} data-testid="screen-commitments">
      <span className={styles.eyebrow}>Upcoming</span>
      {commitments.map((commitment, index) => (
        <div
          className={`${styles.row}${index === 0 ? ` ${styles.rowFirst}` : ""}`}
          data-first={index === 0 ? "true" : undefined}
          key={commitment.id}
        >
          <span>
            {formatShortDate(commitment.dueDate)} · {commitment.label} · IN{" "}
            {daysUntil(commitment.dueDate)} D
          </span>
          <span>{formatZarDevice(commitment.amountCents)}</span>
        </div>
      ))}
      <span className={styles.meta}>
        {state.finance.source === "demo" ? "DEMO" : "LIVE"} ·{" "}
        {formatDeviceTime(state.device.lastUpdatedAt ?? state.finance.asOf)}
      </span>
    </div>
  );
}

import type { SimulatorEvent, SimulatorState } from "../../../server/domain/device";
import { formatDeviceTime } from "../../../lib/format";
import styles from "../device.module.css";

const MAX_VISIBLE = 3;

export function Notifications({
  state,
  onEvent,
}: {
  state: SimulatorState;
  onEvent: (event: SimulatorEvent) => void;
}) {
  const active = state.finance.notifications.filter((notification) => !notification.acknowledged);
  const visible = active.slice(0, MAX_VISIBLE);
  const hiddenCount = active.length - visible.length;

  return (
    <div className={styles.screenInner} data-testid="screen-notifications">
      <span className={styles.eyebrow}>Alerts · {active.length}</span>
      {visible.length === 0 ? (
        <span className={styles.meta}>NO ALERTS</span>
      ) : (
        visible.map((notification) => {
          const selected = state.device.selectedNotificationId === notification.id;
          const dotClass =
            notification.severity === "warning"
              ? styles.dotWarning
              : notification.severity === "critical"
                ? styles.dotCritical
                : styles.dotInfo;

          return (
            <button
              type="button"
              className={`${styles.notification}${selected ? ` ${styles.notificationSelected}` : ""}`}
              data-testid={`notification-${notification.id}`}
              data-severity={notification.severity}
              aria-pressed={selected}
              key={notification.id}
              onClick={() => onEvent({ type: "ALERT_SELECTED", notificationId: notification.id })}
            >
              <span className={`${styles.dot} ${dotClass}`} aria-hidden="true" />
              <span>
                <span className={styles.rowFirst}>{notification.title}</span>
                <span className={styles.meta}>{notification.message}</span>
              </span>
            </button>
          );
        })
      )}
      {hiddenCount > 0 ? <span className={styles.meta}>+{hiddenCount} more</span> : null}
      <span className={styles.meta}>
        {state.finance.source === "demo" ? "DEMO" : "LIVE"} ·{" "}
        {formatDeviceTime(state.device.lastUpdatedAt ?? state.finance.asOf)}
      </span>
    </div>
  );
}

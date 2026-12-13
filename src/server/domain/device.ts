import { DEFAULT_THRESHOLDS, evaluateHealth, type Thresholds } from "./health";
import type { FinanceSnapshot, HealthState, Notification } from "./finance";

export type ScreenId = "overview" | "spending" | "commitments" | "savings" | "notifications";

export const SCREENS: readonly ScreenId[] = [
  "overview",
  "spending",
  "commitments",
  "savings",
  "notifications",
] as const;

export type DevicePhase =
  | "booting"
  | "ready"
  | "refreshing"
  | "alerting"
  | "acknowledged"
  | "disconnected"
  | "reconnecting";

export interface DeviceSlice {
  phase: DevicePhase;
  screen: ScreenId;
  selectedNotificationId: string | null;
  lastUpdatedAt: string | null;
  refreshError: string | null;
}

export interface SimulatorState {
  device: DeviceSlice;
  finance: FinanceSnapshot;
  health: HealthState;
  thresholds: Thresholds;
}

export type SimulatorEvent =
  | { type: "BOOTED" }
  | { type: "SNAPSHOT_READY"; snapshot: FinanceSnapshot }
  | { type: "SCREEN_NEXT" }
  | { type: "SCREEN_PREV" }
  | { type: "ALERT_SELECTED"; notificationId: string }
  | { type: "REFRESH_REQUESTED" }
  | { type: "REFRESH_SUCCEEDED"; snapshot: FinanceSnapshot }
  | { type: "CONNECTION_LOST"; message: string }
  | { type: "ALERT_ACKNOWLEDGED"; notificationId: string }
  | { type: "SCENARIO_CHANGED"; snapshot: FinanceSnapshot };

const SEVERITY_RANK: Record<Notification["severity"], number> = {
  critical: 3,
  warning: 2,
  info: 1,
};

export function findActiveAlert(finance: FinanceSnapshot): Notification | undefined {
  return finance.notifications
    .filter((notification) => !notification.acknowledged && notification.severity !== "info")
    .sort(
      (a, b) =>
        SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] ||
        b.createdAt.localeCompare(a.createdAt),
    )[0];
}

export function createInitialState(
  finance: FinanceSnapshot,
  thresholds: Thresholds = DEFAULT_THRESHOLDS,
): SimulatorState {
  return {
    device: {
      phase: "booting",
      screen: "overview",
      selectedNotificationId: null,
      lastUpdatedAt: null,
      refreshError: null,
    },
    finance,
    health: evaluateHealth(finance, thresholds),
    thresholds,
  };
}

/** Machine context: the phase is the XState state, so it is not stored here. */
export interface DeviceContext {
  device: Omit<DeviceSlice, "phase">;
  finance: FinanceSnapshot;
  health: HealthState;
  thresholds: Thresholds;
}

export function toDeviceContext(state: SimulatorState): DeviceContext {
  return {
    device: {
      screen: state.device.screen,
      selectedNotificationId: state.device.selectedNotificationId,
      lastUpdatedAt: state.device.lastUpdatedAt,
      refreshError: state.device.refreshError,
    },
    finance: state.finance,
    health: state.health,
    thresholds: state.thresholds,
  };
}

export function toSimulatorState(context: DeviceContext, phase: DevicePhase): SimulatorState {
  return {
    device: { ...context.device, phase },
    finance: context.finance,
    health: context.health,
    thresholds: context.thresholds,
  };
}

export function shiftScreen(screen: ScreenId, direction: 1 | -1): ScreenId {
  const index = SCREENS.indexOf(screen);
  return SCREENS[(index + direction + SCREENS.length) % SCREENS.length];
}

export function withSnapshot(context: DeviceContext, snapshot: FinanceSnapshot): DeviceContext {
  const selectedStillExists = snapshot.notifications.some(
    (notification) => notification.id === context.device.selectedNotificationId,
  );
  return {
    ...context,
    finance: snapshot,
    health: evaluateHealth(snapshot, context.thresholds),
    device: {
      ...context.device,
      lastUpdatedAt: snapshot.asOf,
      refreshError: null,
      selectedNotificationId: selectedStillExists ? context.device.selectedNotificationId : null,
    },
  };
}

export function acknowledgeNotification(
  context: DeviceContext,
  notificationId: string,
): DeviceContext {
  const notification = context.finance.notifications.find((item) => item.id === notificationId);
  if (!notification || notification.acknowledged) return context;

  const finance: FinanceSnapshot = {
    ...context.finance,
    notifications: context.finance.notifications.map((item) =>
      item.id === notificationId ? { ...item, acknowledged: true } : item,
    ),
  };

  return {
    ...context,
    finance,
    health: evaluateHealth(finance, context.thresholds),
    device: {
      ...context.device,
      selectedNotificationId:
        context.device.selectedNotificationId === notificationId
          ? null
          : context.device.selectedNotificationId,
    },
  };
}

export function withScenario(context: DeviceContext, snapshot: FinanceSnapshot): DeviceContext {
  const next = withSnapshot(context, snapshot);
  return {
    ...next,
    device: { ...next.device, screen: "overview", selectedNotificationId: null },
  };
}

export function withScreen(context: DeviceContext, screen: ScreenId): DeviceContext {
  return { ...context, device: { ...context.device, screen } };
}

export function withConnectionLost(context: DeviceContext, message: string): DeviceContext {
  return {
    ...context,
    device: { ...context.device, refreshError: message },
  };
}

export function clearRefreshError(context: DeviceContext): DeviceContext {
  return context.device.refreshError === null
    ? context
    : { ...context, device: { ...context.device, refreshError: null } };
}

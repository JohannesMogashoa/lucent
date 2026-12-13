import { evaluateHealth } from "./health";
import type { FinanceSnapshot, HealthState, Notification } from "./finance";

export type ScreenId = "overview" | "spending" | "commitments" | "savings" | "notifications";

export const SCREENS: readonly ScreenId[] = [
  "overview",
  "spending",
  "commitments",
  "savings",
  "notifications",
] as const;

export type DevicePhase = "booting" | "ready" | "refreshing" | "alerting" | "acknowledged";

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
}

export type SimulatorEvent =
  | { type: "BOOTED" }
  | { type: "SCREEN_NEXT" }
  | { type: "SCREEN_PREV" }
  | { type: "ALERT_SELECTED"; notificationId: string }
  | { type: "REFRESH_REQUESTED" }
  | { type: "REFRESH_SUCCEEDED"; snapshot: FinanceSnapshot }
  | { type: "REFRESH_FAILED"; message: string }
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

export function phaseFor(health: HealthState, finance: FinanceSnapshot): DevicePhase {
  if (findActiveAlert(finance)) return "alerting";
  if (health === "healthy") return "ready";
  if (health === "unknown") return "alerting";
  return "acknowledged";
}

export function createInitialState(finance: FinanceSnapshot): SimulatorState {
  return {
    device: {
      phase: "booting",
      screen: "overview",
      selectedNotificationId: null,
      lastUpdatedAt: null,
      refreshError: null,
    },
    finance,
    health: evaluateHealth(finance),
  };
}

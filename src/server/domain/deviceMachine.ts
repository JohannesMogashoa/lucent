import { assign, setup } from "xstate";
import {
  acknowledgeNotification,
  clearRefreshError,
  findActiveAlert,
  shiftScreen,
  toDeviceContext,
  withConnectionLost,
  withScenario,
  withScreen,
  withSnapshot,
  type DeviceContext,
  type SimulatorEvent,
  type SimulatorState,
} from "./device";

type Context = DeviceContext;

const applyEvent = (context: Context, event: SimulatorEvent): Context => {
  switch (event.type) {
    case "SNAPSHOT_READY":
    case "REFRESH_SUCCEEDED":
      return withSnapshot(context, event.snapshot);
    case "ALERT_ACKNOWLEDGED":
      return acknowledgeNotification(context, event.notificationId);
    case "SCENARIO_CHANGED":
      return withScenario(context, event.snapshot);
    default:
      return context;
  }
};

/** Four-way phase resolution, in priority order, against the current context. */
const applyTransitions = [
  { target: "alerting", guard: "hasActiveAlert", actions: "apply" },
  { target: "ready", guard: "isHealthy", actions: "apply" },
  { target: "alerting", guard: "isUnknown", actions: "apply" },
  { target: "acknowledged", actions: "apply" },
] as const;

/** Data events apply first, then resolve the phase against the new context. */
const applyAndResolve = { target: "resolving", actions: "apply" } as const;

const activeEvents = {
  SCREEN_NEXT: { actions: "nextScreen" },
  SCREEN_PREV: { actions: "prevScreen" },
  ALERT_SELECTED: [{ guard: "isNotificationsScreen", actions: "selectNotification" }],
  REFRESH_REQUESTED: { target: "refreshing", actions: "startRefresh" },
  CONNECTION_LOST: { target: "disconnected", actions: "connectionLost" },
  REFRESH_SUCCEEDED: applyAndResolve,
  ALERT_ACKNOWLEDGED: applyAndResolve,
  SCENARIO_CHANGED: applyAndResolve,
} as const;

const deviceMachine = setup({
  types: {} as { context: Context; events: SimulatorEvent },
  actions: {
    apply: assign(({ context, event }) => applyEvent(context, event)),
    connectionLost: assign(({ context, event }) =>
      withConnectionLost(
        context,
        (event as Extract<SimulatorEvent, { type: "CONNECTION_LOST" }>).message,
      ),
    ),
    startRefresh: assign(({ context }) => clearRefreshError(context)),
    nextScreen: assign(({ context }) => withScreen(context, shiftScreen(context.device.screen, 1))),
    prevScreen: assign(({ context }) =>
      withScreen(context, shiftScreen(context.device.screen, -1)),
    ),
    selectNotification: assign(({ context, event }) => ({
      ...context,
      device: {
        ...context.device,
        selectedNotificationId: (event as Extract<SimulatorEvent, { type: "ALERT_SELECTED" }>)
          .notificationId,
      },
    })),
  },
  guards: {
    hasActiveAlert: ({ context }) => findActiveAlert(context.finance) !== undefined,
    isHealthy: ({ context }) => context.health === "healthy",
    isUnknown: ({ context }) => context.health === "unknown",
    isNotificationsScreen: ({ context }) => context.device.screen === "notifications",
  },
});

export function createDeviceMachine(initial: SimulatorState) {
  return deviceMachine.createMachine({
    context: toDeviceContext(initial),
    initial: "booting",
    states: {
      booting: {
        on: {
          SNAPSHOT_READY: { actions: "apply" },
          BOOTED: applyTransitions,
          SCENARIO_CHANGED: { actions: "apply" },
          CONNECTION_LOST: { target: "disconnected", actions: "connectionLost" },
        },
      },
      refreshing: {
        on: {
          REFRESH_SUCCEEDED: applyAndResolve,
          SCENARIO_CHANGED: applyAndResolve,
          CONNECTION_LOST: { target: "disconnected", actions: "connectionLost" },
        },
      },
      reconnecting: {
        on: {
          REFRESH_SUCCEEDED: applyAndResolve,
          SCENARIO_CHANGED: applyAndResolve,
          CONNECTION_LOST: { target: "disconnected", actions: "connectionLost" },
        },
      },
      resolving: { always: applyTransitions },
      ready: { on: activeEvents },
      acknowledged: { on: activeEvents },
      alerting: { on: activeEvents },
      disconnected: {
        on: {
          REFRESH_REQUESTED: { target: "reconnecting", actions: "startRefresh" },
          REFRESH_SUCCEEDED: applyAndResolve,
          SCENARIO_CHANGED: applyAndResolve,
          CONNECTION_LOST: { target: "disconnected", actions: "connectionLost" },
          SCREEN_NEXT: { actions: "nextScreen" },
          SCREEN_PREV: { actions: "prevScreen" },
          ALERT_SELECTED: [{ guard: "isNotificationsScreen", actions: "selectNotification" }],
          ALERT_ACKNOWLEDGED: applyAndResolve,
        },
      },
    },
  });
}

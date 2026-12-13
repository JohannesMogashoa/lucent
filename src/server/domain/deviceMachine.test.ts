import { createActor } from "xstate";
import { describe, expect, it } from "vitest";
import {
  createInitialState,
  toSimulatorState,
  type DevicePhase,
  type SimulatorState,
} from "./device";
import { createDeviceMachine } from "./deviceMachine";
import { createDemoSnapshot } from "../infrastructure/demoData";
import { DEFAULT_THRESHOLDS, resolveThresholds, type Thresholds } from "./health";
import type { FinanceSnapshot } from "../domain/finance";

const now = new Date(2026, 11, 13, 21, 0, 0);
type Preset = "healthy" | "warning" | "critical" | "upcoming-debit" | "savings-milestone";

function setup(preset: Preset = "healthy", thresholds: Thresholds = DEFAULT_THRESHOLDS) {
  const actor = createActor(
    createDeviceMachine(createInitialState(createDemoSnapshot(now, preset), thresholds)),
  ).start();
  const snapshot = (): SimulatorState => {
    const current = actor.getSnapshot();
    return toSimulatorState(current.context, current.value as DevicePhase);
  };
  return { actor, snapshot };
}

function boot(preset: Preset = "healthy", thresholds: Thresholds = DEFAULT_THRESHOLDS) {
  const { actor, snapshot } = setup(preset, thresholds);
  actor.send({ type: "SNAPSHOT_READY", snapshot: createDemoSnapshot(now, preset) });
  actor.send({ type: "BOOTED" });
  return { actor, snapshot };
}

function warningId(finance: SimulatorState["finance"]): string {
  return finance.notifications.find((notification) => notification.severity === "warning")!.id;
}

describe("device machine lifecycle", () => {
  it("starts booting on the overview with no last-updated timestamp", () => {
    const { snapshot } = setup("healthy");
    expect(snapshot().device.phase).toBe("booting");
    expect(snapshot().device.screen).toBe("overview");
    expect(snapshot().device.lastUpdatedAt).toBeNull();
    expect(snapshot().device.refreshError).toBeNull();
  });
  it("stays booting until BOOTED and then resolves healthy to ready", () => {
    const { actor, snapshot } = setup("healthy");
    expect(snapshot().device.phase).toBe("booting");

    actor.send({ type: "SNAPSHOT_READY", snapshot: createDemoSnapshot(now, "healthy") });
    expect(snapshot().device.phase).toBe("booting");
    expect(snapshot().device.lastUpdatedAt).toBe(createDemoSnapshot(now, "healthy").asOf);

    actor.send({ type: "BOOTED" });
    expect(snapshot().device.phase).toBe("ready");
  });

  it("resolves warning and critical presets to alerting", () => {
    for (const preset of ["warning", "critical"] as const) {
      const { actor, snapshot } = setup(preset);
      actor.send({ type: "SNAPSHOT_READY", snapshot: createDemoSnapshot(now, preset) });
      actor.send({ type: "BOOTED" });
      expect(snapshot().device.phase).toBe("alerting");
    }
  });

  it("is alerting for unknown health and acknowledged for warning without active alerts", () => {
    const base = createDemoSnapshot(now, "healthy");
    const withoutCheque: FinanceSnapshot = {
      ...base,
      accounts: base.accounts.filter((account) => account.kind !== "cheque"),
    };
    const warning = createDemoSnapshot(now, "warning");
    const warningNoAlerts: FinanceSnapshot = {
      ...warning,
      notifications: warning.notifications.map((notification) => ({
        ...notification,
        severity: "info",
      })),
    };

    const unknown = setup("healthy");
    unknown.actor.send({ type: "SNAPSHOT_READY", snapshot: withoutCheque });
    unknown.actor.send({ type: "BOOTED" });
    expect(unknown.snapshot().device.phase).toBe("alerting");

    const warningState = setup("warning");
    warningState.actor.send({ type: "SNAPSHOT_READY", snapshot: warningNoAlerts });
    warningState.actor.send({ type: "BOOTED" });
    expect(warningState.snapshot().device.phase).toBe("acknowledged");
  });

  it("wraps navigation and blocks it while booting or refreshing", () => {
    const { actor, snapshot } = setup("healthy");
    actor.send({ type: "SNAPSHOT_READY", snapshot: createDemoSnapshot(now, "healthy") });
    actor.send({ type: "SCREEN_NEXT" });
    expect(snapshot().device.screen).toBe("overview");

    actor.send({ type: "BOOTED" });
    actor.send({ type: "SCREEN_NEXT" });
    expect(snapshot().device.screen).toBe("spending");

    for (let index = 0; index < 3; index += 1) {
      actor.send({ type: "SCREEN_NEXT" });
    }
    expect(snapshot().device.screen).toBe("notifications");

    actor.send({ type: "SCREEN_NEXT" });
    expect(snapshot().device.screen).toBe("overview");

    actor.send({ type: "REFRESH_REQUESTED" });
    expect(snapshot().device.phase).toBe("refreshing");
    actor.send({ type: "SCREEN_PREV" });
    expect(snapshot().device.screen).toBe("overview");
  });

  it("wraps navigation backwards from overview to notifications", () => {
    const { actor, snapshot } = boot("healthy");
    actor.send({ type: "SCREEN_PREV" });
    expect(snapshot().device.screen).toBe("notifications");
    actor.send({ type: "SCREEN_NEXT" });
    expect(snapshot().device.screen).toBe("overview");
  });

  it("ignores a second refresh request while refreshing", () => {
    const { actor, snapshot } = boot("healthy");
    actor.send({ type: "REFRESH_REQUESTED" });
    const refreshing = snapshot();
    actor.send({ type: "REFRESH_REQUESTED" });
    expect(snapshot()).toEqual(refreshing);
  });

  it("applies a successful refresh, recomputes the phase and clears errors", () => {
    const { actor, snapshot } = boot("healthy");
    actor.send({ type: "REFRESH_REQUESTED" });
    expect(snapshot().device.phase).toBe("refreshing");

    const next = createDemoSnapshot(now, "warning");
    actor.send({ type: "REFRESH_SUCCEEDED", snapshot: next });
    expect(snapshot().finance).toBe(next);
    expect(snapshot().health).toBe("warning");
    expect(snapshot().device.phase).toBe("alerting");
    expect(snapshot().device.lastUpdatedAt).toBe(next.asOf);
    expect(snapshot().device.refreshError).toBeNull();
  });

  it("goes disconnected on failure, keeps last-known data and recovers on retry", () => {
    const { actor, snapshot } = boot("healthy");
    const lastKnown = snapshot().finance;

    actor.send({ type: "REFRESH_REQUESTED" });
    actor.send({ type: "CONNECTION_LOST", message: "Offline" });

    expect(snapshot().device.phase).toBe("disconnected");
    expect(snapshot().finance).toBe(lastKnown);
    expect(snapshot().device.lastUpdatedAt).toBe(lastKnown.asOf);
    expect(snapshot().device.refreshError).toBe("Offline");

    actor.send({ type: "REFRESH_REQUESTED" });
    expect(snapshot().device.phase).toBe("reconnecting");

    const recovered = createDemoSnapshot(now, "healthy");
    actor.send({ type: "REFRESH_SUCCEEDED", snapshot: recovered });
    expect(snapshot().device.phase).toBe("ready");
    expect(snapshot().device.refreshError).toBeNull();
    expect(snapshot().finance).toBe(recovered);
  });

  it("clears a selected notification that no longer exists after refresh", () => {
    const { actor, snapshot } = boot("warning");
    for (let index = 0; index < 4; index += 1) {
      actor.send({ type: "SCREEN_NEXT" });
    }
    const id = warningId(snapshot().finance);
    actor.send({ type: "ALERT_SELECTED", notificationId: id });
    expect(snapshot().device.selectedNotificationId).toBe(id);

    actor.send({ type: "REFRESH_SUCCEEDED", snapshot: createDemoSnapshot(now, "healthy") });
    expect(snapshot().device.selectedNotificationId).toBeNull();
  });

  it("uses configured thresholds when applying refreshes", () => {
    const { actor, snapshot } = boot("healthy", resolveThresholds({ warningBudgetRatio: 0.5 }));

    // The healthy preset has only info notifications, so warning health
    // resolves to `acknowledged` under the existing M2 phase resolution.
    expect(snapshot().device.phase).toBe("acknowledged");
    expect(snapshot().health).toBe("warning");

    actor.send({ type: "REFRESH_SUCCEEDED", snapshot: createDemoSnapshot(now, "healthy") });
    expect(snapshot().health).toBe("warning");
    expect(snapshot().device.phase).toBe("acknowledged");
  });

  it("resolves the upcoming-debit preset to alerting with a reminder", () => {
    const { snapshot } = boot("upcoming-debit");

    expect(snapshot().device.phase).toBe("alerting");
    expect(snapshot().health).toBe("healthy");
    expect(
      snapshot().finance.notifications.some(
        (notification) =>
          notification.severity === "warning" && notification.title.includes("School fees"),
      ),
    ).toBe(true);
  });

  it("resolves the savings-milestone preset to ready", () => {
    const { snapshot } = boot("savings-milestone");

    expect(snapshot().device.phase).toBe("ready");
    expect(snapshot().health).toBe("healthy");
  });

  it("acknowledges the active alert and ignores duplicates", () => {
    const { actor, snapshot } = boot("warning");
    const id = warningId(snapshot().finance);

    actor.send({ type: "ALERT_ACKNOWLEDGED", notificationId: id });
    expect(snapshot().device.phase).toBe("acknowledged");
    expect(
      snapshot().finance.notifications.find((notification) => notification.id === id)?.acknowledged,
    ).toBe(true);

    const before = snapshot();
    actor.send({ type: "ALERT_ACKNOWLEDGED", notificationId: id });
    expect(snapshot()).toEqual(before);
  });

  it("acknowledging an info notification leaves the phase ready", () => {
    const { actor, snapshot } = boot("healthy");
    const info = snapshot().finance.notifications.find(
      (notification) => notification.severity === "info",
    )!;
    actor.send({ type: "ALERT_ACKNOWLEDGED", notificationId: info.id });
    expect(snapshot().device.phase).toBe("ready");
    expect(
      snapshot().finance.notifications.find((notification) => notification.id === info.id)
        ?.acknowledged,
    ).toBe(true);
  });

  it("only selects alerts on the notifications screen", () => {
    const { actor, snapshot } = boot("warning");
    const id = warningId(snapshot().finance);

    actor.send({ type: "ALERT_SELECTED", notificationId: id });
    expect(snapshot().device.selectedNotificationId).toBeNull();

    for (let index = 0; index < 4; index += 1) {
      actor.send({ type: "SCREEN_NEXT" });
    }
    expect(snapshot().device.screen).toBe("notifications");

    actor.send({ type: "ALERT_SELECTED", notificationId: id });
    expect(snapshot().device.selectedNotificationId).toBe(id);
  });

  it("resets to overview and recomputes when the scenario changes, including during refresh", () => {
    const { actor, snapshot } = boot("warning");
    for (let index = 0; index < 4; index += 1) {
      actor.send({ type: "SCREEN_NEXT" });
    }
    const id = warningId(snapshot().finance);
    actor.send({ type: "ALERT_SELECTED", notificationId: id });
    expect(snapshot().device.selectedNotificationId).toBe(id);

    actor.send({ type: "SCENARIO_CHANGED", snapshot: createDemoSnapshot(now, "healthy") });
    expect(snapshot().device.screen).toBe("overview");
    expect(snapshot().device.selectedNotificationId).toBeNull();
    expect(snapshot().device.phase).toBe("ready");
    expect(snapshot().health).toBe("healthy");

    actor.send({ type: "REFRESH_REQUESTED" });
    const critical = createDemoSnapshot(now, "critical");
    actor.send({ type: "SCENARIO_CHANGED", snapshot: critical });
    expect(snapshot().device.phase).toBe("alerting");
    expect(snapshot().device.screen).toBe("overview");
    expect(snapshot().device.refreshError).toBeNull();
    expect(snapshot().health).toBe("critical");
    expect(snapshot().device.lastUpdatedAt).toBe(critical.asOf);
  });

  it("allows navigation while disconnected but blocks it while reconnecting", () => {
    const { actor, snapshot } = boot("healthy");
    actor.send({ type: "CONNECTION_LOST", message: "Offline" });
    expect(snapshot().device.phase).toBe("disconnected");

    actor.send({ type: "SCREEN_NEXT" });
    expect(snapshot().device.screen).toBe("spending");

    actor.send({ type: "REFRESH_REQUESTED" });
    expect(snapshot().device.phase).toBe("reconnecting");
    actor.send({ type: "SCREEN_NEXT" });
    expect(snapshot().device.screen).toBe("spending");
  });
});

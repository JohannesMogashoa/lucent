import { describe, expect, it } from "vitest";
import { createInitialState, phaseFor, reducer, type SimulatorState } from "./device";
import { createDemoSnapshot } from "../infrastructure/demoData";

const now = new Date(2026, 11, 13, 21, 0, 0);

function readyState(preset: "healthy" | "warning" | "critical"): SimulatorState {
  return createInitialState(createDemoSnapshot(now, preset));
}

describe("device phase", () => {
  it("is ready for a healthy snapshot", () => {
    expect(phaseFor("healthy", createDemoSnapshot(now, "healthy"))).toBe("ready");
  });

  it("is alerting while a warning or critical alert is unacknowledged", () => {
    expect(phaseFor("warning", createDemoSnapshot(now, "warning"))).toBe("alerting");
    expect(phaseFor("critical", createDemoSnapshot(now, "critical"))).toBe("alerting");
  });

  it("is acknowledged after the active alerts are acknowledged", () => {
    const snapshot = createDemoSnapshot(now, "warning");
    const acknowledged = {
      ...snapshot,
      notifications: snapshot.notifications.map((notification) => ({
        ...notification,
        acknowledged: true,
      })),
    };
    expect(phaseFor("warning", acknowledged)).toBe("acknowledged");
  });

  it("is alerting for unknown health", () => {
    expect(phaseFor("unknown", createDemoSnapshot(now, "healthy"))).toBe("alerting");
  });

  it("starts booting on the overview screen", () => {
    const state = readyState("healthy");
    expect(state.device.phase).toBe("booting");
    expect(state.device.screen).toBe("overview");
    expect(state.device.lastUpdatedAt).toBeNull();
  });
});

function booted(preset: "healthy" | "warning" | "critical" = "healthy"): SimulatorState {
  return reducer(readyState(preset), { type: "BOOTED" });
}

describe("device reducer", () => {
  it("wraps navigation in both directions", () => {
    let state = booted();
    state = reducer(state, { type: "SCREEN_PREV" });
    expect(state.device.screen).toBe("notifications");
    state = reducer(state, { type: "SCREEN_NEXT" });
    expect(state.device.screen).toBe("overview");
  });

  it("ignores navigation while booting or refreshing", () => {
    const booting = readyState("healthy");
    expect(reducer(booting, { type: "SCREEN_NEXT" }).device.screen).toBe("overview");
    const refreshing = reducer(booted(), { type: "REFRESH_REQUESTED" });
    expect(reducer(refreshing, { type: "SCREEN_NEXT" }).device.screen).toBe("overview");
  });

  it("is duplicate-safe for refresh requests", () => {
    const first = reducer(booted(), { type: "REFRESH_REQUESTED" });
    expect(reducer(first, { type: "REFRESH_REQUESTED" })).toEqual(first);
  });

  it("updates data, health and last-updated on success", () => {
    const current = booted("healthy");
    const next = createDemoSnapshot(new Date(now.getTime() + 60_000), "warning");
    const updated = reducer(current, { type: "REFRESH_SUCCEEDED", snapshot: next });
    expect(updated.finance).toBe(next);
    expect(updated.health).toBe("warning");
    expect(updated.device.lastUpdatedAt).toBe(next.asOf);
    expect(updated.device.phase).toBe("alerting");
  });

  it("acknowledges the only active warning and leaves alerting", () => {
    const warning = booted("warning");
    const active = warning.finance.notifications.find(
      (notification) => notification.severity === "warning",
    )!;
    const acknowledged = reducer(warning, {
      type: "ALERT_ACKNOWLEDGED",
      notificationId: active.id,
    });
    expect(acknowledged.device.phase).toBe("acknowledged");
    expect(
      acknowledged.finance.notifications.find((notification) => notification.id === active.id)
        ?.acknowledged,
    ).toBe(true);
  });

  it("does not change phase when acknowledging an info-only notification", () => {
    const healthy = booted("healthy");
    const info = healthy.finance.notifications[0]!;
    expect(
      reducer(healthy, { type: "ALERT_ACKNOWLEDGED", notificationId: info.id }).device.phase,
    ).toBe("ready");
  });

  it("resets to overview with the new scenario", () => {
    const critical = createDemoSnapshot(now, "critical");
    const changed = reducer(booted("healthy"), { type: "SCENARIO_CHANGED", snapshot: critical });
    expect(changed.device.screen).toBe("overview");
    expect(changed.health).toBe("critical");
    expect(changed.device.phase).toBe("alerting");
    expect(changed.device.lastUpdatedAt).toBe(critical.asOf);
  });

  it("records refresh failure and restores the prior phase", () => {
    const current = booted("healthy");
    const refreshing = reducer(current, { type: "REFRESH_REQUESTED" });
    const failed = reducer(refreshing, { type: "REFRESH_FAILED", message: "Offline" });
    expect(failed.device.phase).toBe("ready");
    expect(failed.device.refreshError).toBe("Offline");
  });

  it("only selects alerts on the notifications screen", () => {
    const overview = booted();
    expect(
      reducer(overview, { type: "ALERT_SELECTED", notificationId: "x" }).device
        .selectedNotificationId,
    ).toBeNull();
    let notifications = overview;
    for (let index = 0; index < 4; index += 1) {
      notifications = reducer(notifications, { type: "SCREEN_NEXT" });
    }
    expect(
      reducer(notifications, { type: "ALERT_SELECTED", notificationId: "x" }).device
        .selectedNotificationId,
    ).toBe("x");
  });

  it("clears a selected notification that no longer exists after refresh", () => {
    let state = booted("warning");
    for (let index = 0; index < 4; index += 1) {
      state = reducer(state, { type: "SCREEN_NEXT" });
    }
    const selected = state.finance.notifications.find(
      (notification) => notification.severity === "warning",
    )!;
    state = reducer(state, { type: "ALERT_SELECTED", notificationId: selected.id });
    expect(state.device.selectedNotificationId).toBe(selected.id);

    const refreshed = reducer(state, {
      type: "REFRESH_SUCCEEDED",
      snapshot: createDemoSnapshot(now, "healthy"),
    });
    expect(refreshed.device.selectedNotificationId).toBeNull();
  });

  it("is a no-op when acknowledging an already-acknowledged notification", () => {
    const state = booted("healthy");
    const info = state.finance.notifications[0]!;
    const once = reducer(state, { type: "ALERT_ACKNOWLEDGED", notificationId: info.id });
    expect(reducer(once, { type: "ALERT_ACKNOWLEDGED", notificationId: info.id })).toEqual(once);
  });

  it("resets to overview and clears refresh errors when the scenario changes during refresh", () => {
    const refreshing = reducer(booted("healthy"), { type: "REFRESH_REQUESTED" });
    const changed = reducer(refreshing, {
      type: "SCENARIO_CHANGED",
      snapshot: createDemoSnapshot(now, "critical"),
    });
    expect(changed.device.screen).toBe("overview");
    expect(changed.device.phase).toBe("alerting");
    expect(changed.device.refreshError).toBeNull();
    expect(changed.health).toBe("critical");
  });

  it("applies SNAPSHOT_READY and keeps the boot phase until boot completes", () => {
    const next = createDemoSnapshot(now, "critical");
    const updated = reducer(readyState("healthy"), { type: "SNAPSHOT_READY", snapshot: next });
    expect(updated.finance).toBe(next);
    expect(updated.health).toBe("critical");
    expect(updated.device.lastUpdatedAt).toBe(next.asOf);
    expect(updated.device.phase).toBe("booting");
  });

  it("resolves the phase from the loaded snapshot when not booting", () => {
    const current = booted("healthy");
    const next = createDemoSnapshot(now, "warning");
    const updated = reducer(current, { type: "SNAPSHOT_READY", snapshot: next });
    expect(updated.device.phase).toBe("alerting");
    expect(updated.device.lastUpdatedAt).toBe(next.asOf);
    expect(updated.device.refreshError).toBeNull();
  });
});

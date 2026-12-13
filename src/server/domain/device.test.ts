import { describe, expect, it } from "vitest";
import { createInitialState, phaseFor, type SimulatorState } from "./device";
import { createDemoSnapshot } from "../infrastructure/demoData";
import type { FinanceSnapshot } from "./finance";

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
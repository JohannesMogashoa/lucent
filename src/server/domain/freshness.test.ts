import { describe, expect, it } from "vitest";
import {
  DEFAULT_FRESHNESS_TICK_MS,
  DEFAULT_STALE_AFTER_MS,
  evaluateFreshness,
  resolveDisplayFreshness,
} from "./freshness";
import type { DevicePhase } from "./device";

const now = new Date(2026, 11, 13, 12, 0, 0);

describe("evaluateFreshness", () => {
  it("is unavailable without a last-updated timestamp", () => {
    expect(evaluateFreshness({ now, lastUpdatedAt: null })).toEqual({
      state: "unavailable",
      ageMs: null,
      asOf: null,
    });
  });

  it("is fresh at zero age and reports the exact age", () => {
    expect(evaluateFreshness({ now, lastUpdatedAt: now.toISOString() })).toEqual({
      state: "fresh",
      ageMs: 0,
      asOf: now.toISOString(),
    });
  });

  it("is fresh just before the default five-minute threshold", () => {
    const freshness = evaluateFreshness({
      now,
      lastUpdatedAt: new Date(now.getTime() - 4 * 60_000 - 59_000).toISOString(),
    });

    expect(freshness.state).toBe("fresh");
    expect(freshness.ageMs).toBe(4 * 60_000 + 59_000);
  });

  it("is stale at the default five-minute threshold and after", () => {
    expect(
      evaluateFreshness({
        now,
        lastUpdatedAt: new Date(now.getTime() - DEFAULT_STALE_AFTER_MS).toISOString(),
      }).state,
    ).toBe("stale");
    expect(
      evaluateFreshness({
        now,
        lastUpdatedAt: new Date(now.getTime() - 10 * 60_000).toISOString(),
      }).state,
    ).toBe("stale");
  });

  it("honours a custom stale-after threshold", () => {
    expect(
      evaluateFreshness({
        now,
        lastUpdatedAt: new Date(now.getTime() - 30_000).toISOString(),
        staleAfterMs: 60_000,
      }).state,
    ).toBe("fresh");
    expect(
      evaluateFreshness({
        now,
        lastUpdatedAt: new Date(now.getTime() - 120_000).toISOString(),
        staleAfterMs: 60_000,
      }).state,
    ).toBe("stale");
  });

  it("is unavailable for an invalid timestamp but keeps the raw value", () => {
    expect(evaluateFreshness({ now, lastUpdatedAt: "not-a-date" })).toEqual({
      state: "unavailable",
      ageMs: null,
      asOf: "not-a-date",
    });
  });

  it("treats a future timestamp as fresh with a negative age", () => {
    const freshness = evaluateFreshness({
      now,
      lastUpdatedAt: new Date(now.getTime() + 60_000).toISOString(),
    });

    expect(freshness.state).toBe("fresh");
    expect(freshness.ageMs).toBe(-60_000);
  });

  it("exposes the default tick cadence", () => {
    expect(DEFAULT_FRESHNESS_TICK_MS).toBe(30_000);
  });
});

describe("resolveDisplayFreshness", () => {
  const fresh = { state: "fresh" as const, ageMs: 0, asOf: null };

  it("maps connection states to stale regardless of the data age", () => {
    expect(resolveDisplayFreshness("disconnected", fresh)).toBe("stale");
    expect(resolveDisplayFreshness("reconnecting", fresh)).toBe("stale");
  });

  it("passes through readiness and refreshing states", () => {
    const phases: DevicePhase[] = ["ready", "refreshing", "acknowledged", "booting", "alerting"];
    for (const phase of phases) {
      expect(resolveDisplayFreshness(phase, fresh)).toBe("fresh");
    }
  });
});

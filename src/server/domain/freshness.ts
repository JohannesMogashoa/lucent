import type { DevicePhase } from "./device";

export type FreshnessState = "fresh" | "stale" | "unavailable";

export interface Freshness {
  state: FreshnessState;
  ageMs: number | null;
  asOf: string | null;
}

export const DEFAULT_STALE_AFTER_MS = 5 * 60 * 1000;
export const DEFAULT_FRESHNESS_TICK_MS = 30 * 1000;

export function evaluateFreshness(input: {
  now: Date;
  lastUpdatedAt: string | null;
  staleAfterMs?: number;
}): Freshness {
  if (!input.lastUpdatedAt) {
    return { state: "unavailable", ageMs: null, asOf: null };
  }

  const asOf = new Date(input.lastUpdatedAt);
  if (Number.isNaN(asOf.getTime())) {
    return { state: "unavailable", ageMs: null, asOf: input.lastUpdatedAt };
  }

  const ageMs = input.now.getTime() - asOf.getTime();
  const staleAfterMs = input.staleAfterMs ?? DEFAULT_STALE_AFTER_MS;

  return {
    state: ageMs >= staleAfterMs ? "stale" : "fresh",
    ageMs,
    asOf: input.lastUpdatedAt,
  };
}

export function resolveDisplayFreshness(phase: DevicePhase, freshness: Freshness): FreshnessState {
  return phase === "disconnected" || phase === "reconnecting" ? "stale" : freshness.state;
}

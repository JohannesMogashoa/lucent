"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useActorRef, useSelector } from "@xstate/react";
import { createDemoSnapshot, type DemoPresetId } from "../../server/infrastructure/demoData";
import { createDemoProvider } from "../../server/infrastructure/demoProvider";
import type { FinanceProvider } from "../../server/infrastructure/financeProvider";
import {
  applyAcknowledgedNotifications,
  loadAcknowledgedIds,
  saveAcknowledgedIds,
} from "../../lib/acknowledgements";
import {
  fetchServerAcknowledgedIds,
  saveServerAcknowledgedIds,
} from "../../lib/serverAcknowledgements";
import type { FinanceSnapshot } from "../../server/domain/finance";
import { DEFAULT_THRESHOLDS, resolveThresholds } from "../../server/domain/health";
import type { Thresholds } from "../../server/domain/health";
import {
  DEFAULT_FRESHNESS_TICK_MS,
  evaluateFreshness,
  resolveDisplayFreshness,
  type FreshnessState,
} from "../../server/domain/freshness";
import {
  createInitialState,
  toSimulatorState,
  type DevicePhase,
  type SimulatorEvent,
} from "../../server/domain/device";
import { createDeviceMachine } from "../../server/domain/deviceMachine";

const DEFAULT_BOOT_MS = 600;

/** Layout effect on the client, passive effect on the server (no SSR warning). */
const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Deterministic placeholder so the first render (and prerender) matches on server and client. */
const PLACEHOLDER_NOW = new Date("2026-01-01T00:00:00.000Z");

export interface UseSimulatorOptions {
  initialPreset?: DemoPresetId;
  provider?: FinanceProvider;
  bootMs?: number;
  /**
   * How old a snapshot may be before the UI calls it stale. Defaults to five
   * minutes.
   */
  staleAfterMs?: number;
  /** How often the clock advances; defaults to 30 seconds. */
  tickMs?: number;
  /**
   * Partial thresholds resolved over the defaults. Pass a stable object: an
   * inline literal recreates the machine on every render.
   */
  thresholds?: Partial<Thresholds>;
  /**
   * Live mode: demo presets are disabled so a preset can never overwrite real
   * data. Boot/refresh still go through the injected provider.
   */
  live?: boolean;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Refresh failed.";
}

export function useSimulator(options: UseSimulatorOptions = {}) {
  const {
    initialPreset = "healthy",
    provider,
    bootMs = DEFAULT_BOOT_MS,
    staleAfterMs,
    tickMs = DEFAULT_FRESHNESS_TICK_MS,
    thresholds,
    live = false,
  } = options;

  // Stable default keeps the machine (and actor) from being rebuilt on unrelated renders.
  const resolvedThresholds = useMemo(
    () => (thresholds ? resolveThresholds(thresholds) : DEFAULT_THRESHOLDS),
    [thresholds],
  );

  const [preset, setPresetState] = useState<DemoPresetId>(initialPreset);

  const machine = useMemo(
    () =>
      createDeviceMachine(
        createInitialState(createDemoSnapshot(PLACEHOLDER_NOW, initialPreset), resolvedThresholds),
      ),
    [initialPreset, resolvedThresholds],
  );
  const actor = useActorRef(machine);
  const state = useSelector(actor, (snapshot) =>
    toSimulatorState(snapshot.context, snapshot.value as DevicePhase),
  );

  // The clock starts from a deterministic placeholder so prerendering and the
  // first client render agree; a layout effect then sets the real time before
  // paint, so the real snapshot is never measured from the placeholder.
  const [now, setNow] = useState<Date>(PLACEHOLDER_NOW);

  useIsomorphicLayoutEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), tickMs);
    return () => window.clearInterval(id);
  }, [tickMs]);

  const freshness = useMemo<FreshnessState>(
    () =>
      resolveDisplayFreshness(
        state.device.phase,
        evaluateFreshness({
          now,
          lastUpdatedAt: state.device.lastUpdatedAt,
          staleAfterMs,
        }),
      ),
    [state.device.phase, state.device.lastUpdatedAt, now, staleAfterMs],
  );

  const requestRef = useRef(0);
  const hasLoadedRef = useRef(false);
  const acknowledgedIds = useRef<Set<string>>(new Set());
  const activeProvider = useMemo(() => provider ?? createDemoProvider(preset), [provider, preset]);

  const withAcknowledgements = useCallback(
    (snapshot: FinanceSnapshot) =>
      applyAcknowledgedNotifications(snapshot, acknowledgedIds.current),
    [],
  );

  // Initial load: exactly once per mount. Preset switches use SCENARIO_CHANGED, not a reload.
  // In live mode acknowledgements come from the server so they survive reloads and
  // are shared by every device for the operator; a failed read fails closed and
  // leaves alerts unacknowledged rather than trusting a local list.
  useEffect(() => {
    if (hasLoadedRef.current) return;
    hasLoadedRef.current = true;

    const initialProvider = provider ?? createDemoProvider(initialPreset);
    const started = Date.now();

    async function load() {
      let ids = live ? new Set<string>() : loadAcknowledgedIds();
      if (live) {
        try {
          ids = new Set(await fetchServerAcknowledgedIds());
        } catch {
          ids = new Set();
        }
      }
      acknowledgedIds.current = ids;

      const snapshot = await initialProvider.getSnapshot(new Date());
      actor.send({ type: "SNAPSHOT_READY", snapshot: withAcknowledgements(snapshot) });
      const wait = Math.max(0, bootMs - (Date.now() - started));
      window.setTimeout(() => actor.send({ type: "BOOTED" }), wait);
    }

    void load().catch((error: unknown) => {
      actor.send({ type: "CONNECTION_LOST", message: errorMessage(error) });
    });
  }, [actor, bootMs, initialPreset, live, provider, withAcknowledgements]);

  const send = useCallback(
    (event: SimulatorEvent) => {
      if (event.type === "ALERT_ACKNOWLEDGED") {
        const next = new Set(acknowledgedIds.current).add(event.notificationId);
        if (live) {
          void saveServerAcknowledgedIds([...next])
            .then((serverIds) => {
              acknowledgedIds.current = new Set(serverIds);
            })
            .catch(() => {
              // Keep the optimistic local acknowledgement; a later refresh
              // re-reads the server and restores the alert if the save failed.
            });
        } else {
          acknowledgedIds.current = next;
          saveAcknowledgedIds(next);
        }
      }
      actor.send(event);
    },
    [actor, live],
  );

  const refresh = useCallback(() => {
    if (
      state.device.phase === "booting" ||
      state.device.phase === "refreshing" ||
      state.device.phase === "reconnecting"
    ) {
      return;
    }

    const requestId = ++requestRef.current;
    send({ type: "REFRESH_REQUESTED" });

    void (async () => {
      let ids = acknowledgedIds.current;
      if (live) {
        try {
          ids = new Set([...ids, ...(await fetchServerAcknowledgedIds())]);
        } catch {
          // Keep the last known set; the financial snapshot still refreshes.
        }
      }
      acknowledgedIds.current = ids;

      const snapshot = await activeProvider.getSnapshot(new Date());
      if (requestId === requestRef.current) {
        send({ type: "REFRESH_SUCCEEDED", snapshot: withAcknowledgements(snapshot) });
      }
    })().catch((error: unknown) => {
      if (requestId === requestRef.current) {
        send({ type: "CONNECTION_LOST", message: errorMessage(error) });
      }
    });
  }, [activeProvider, live, send, state.device.phase, withAcknowledgements]);

  const setPreset = useCallback(
    (next: DemoPresetId) => {
      if (live) return;
      requestRef.current += 1;
      setPresetState(next);
      send({
        type: "SCENARIO_CHANGED",
        snapshot: withAcknowledgements(createDemoSnapshot(new Date(), next)),
      });
    },
    [send, live, withAcknowledgements],
  );

  return { state, preset, refresh, setPreset, send, freshness };
}

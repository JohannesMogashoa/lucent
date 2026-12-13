"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useActorRef, useSelector } from "@xstate/react";
import { createDemoSnapshot, type DemoPresetId } from "../../server/infrastructure/demoData";
import { createDemoProvider } from "../../server/infrastructure/demoProvider";
import type { FinanceProvider } from "../../server/infrastructure/financeProvider";
import { DEFAULT_THRESHOLDS, resolveThresholds } from "../../server/domain/health";
import type { Thresholds } from "../../server/domain/health";
import {
  createInitialState,
  toSimulatorState,
  type DevicePhase,
  type SimulatorEvent,
} from "../../server/domain/device";
import { createDeviceMachine } from "../../server/domain/deviceMachine";

const DEFAULT_BOOT_MS = 600;

/** Deterministic placeholder so the first render (and prerender) matches on server and client. */
const PLACEHOLDER_NOW = new Date("2026-01-01T00:00:00.000Z");

export interface UseSimulatorOptions {
  initialPreset?: DemoPresetId;
  provider?: FinanceProvider;
  bootMs?: number;
  /**
   * Partial thresholds resolved over the defaults. Pass a stable object: an
   * inline literal recreates the machine on every render.
   */
  thresholds?: Partial<Thresholds>;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Refresh failed.";
}

export function useSimulator(options: UseSimulatorOptions = {}) {
  const { initialPreset = "healthy", provider, bootMs = DEFAULT_BOOT_MS, thresholds } = options;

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

  const requestRef = useRef(0);
  const hasLoadedRef = useRef(false);
  const activeProvider = useMemo(() => provider ?? createDemoProvider(preset), [provider, preset]);

  // Initial load: exactly once per mount. Preset switches use SCENARIO_CHANGED, not a reload.
  useEffect(() => {
    if (hasLoadedRef.current) return;
    hasLoadedRef.current = true;

    const initialProvider = provider ?? createDemoProvider(initialPreset);
    const started = Date.now();

    initialProvider.getSnapshot(new Date()).then(
      (snapshot) => {
        actor.send({ type: "SNAPSHOT_READY", snapshot });
        const wait = Math.max(0, bootMs - (Date.now() - started));
        window.setTimeout(() => actor.send({ type: "BOOTED" }), wait);
      },
      (error: unknown) => {
        actor.send({ type: "CONNECTION_LOST", message: errorMessage(error) });
      },
    );
  }, [actor, bootMs, initialPreset, provider]);

  const send = useCallback(
    (event: SimulatorEvent) => {
      actor.send(event);
    },
    [actor],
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

    void activeProvider.getSnapshot(new Date()).then(
      (snapshot) => {
        if (requestId === requestRef.current) {
          send({ type: "REFRESH_SUCCEEDED", snapshot });
        }
      },
      (error: unknown) => {
        if (requestId === requestRef.current) {
          send({ type: "CONNECTION_LOST", message: errorMessage(error) });
        }
      },
    );
  }, [activeProvider, send, state.device.phase]);

  const setPreset = useCallback(
    (next: DemoPresetId) => {
      requestRef.current += 1;
      setPresetState(next);
      send({ type: "SCENARIO_CHANGED", snapshot: createDemoSnapshot(new Date(), next) });
    },
    [send],
  );

  return { state, preset, refresh, setPreset, send };
}

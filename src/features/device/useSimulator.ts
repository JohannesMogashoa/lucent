"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { createDemoSnapshot, type DemoPresetId } from "../../server/infrastructure/demoData";
import { createDemoProvider } from "../../server/infrastructure/demoProvider";
import type { FinanceProvider } from "../../server/infrastructure/financeProvider";
import { createInitialState, reducer } from "../../server/domain/device";

const DEFAULT_BOOT_MS = 600;

export interface UseSimulatorOptions {
  initialPreset?: DemoPresetId;
  provider?: FinanceProvider;
  bootMs?: number;
}

export function useSimulator(options: UseSimulatorOptions = {}) {
  const { initialPreset = "healthy", provider, bootMs = DEFAULT_BOOT_MS } = options;
  const [preset, setPresetState] = useState<DemoPresetId>(initialPreset);
  const [state, dispatch] = useReducer(reducer, undefined, () =>
    createInitialState(createDemoSnapshot(new Date(), initialPreset)),
  );
  const requestRef = useRef(0);
  const activeProvider = useMemo(() => provider ?? createDemoProvider(preset), [provider, preset]);

  useEffect(() => {
    if (bootMs <= 0) {
      dispatch({ type: "BOOTED" });
      return;
    }
    const timer = window.setTimeout(() => dispatch({ type: "BOOTED" }), bootMs);
    return () => window.clearTimeout(timer);
  }, [bootMs]);

  const refresh = useCallback(() => {
    if (state.device.phase === "refreshing") return;
    dispatch({ type: "REFRESH_REQUESTED" });
    const requestId = ++requestRef.current;
    void activeProvider.getSnapshot(new Date()).then(
      (snapshot) => {
        if (requestId === requestRef.current) {
          dispatch({ type: "REFRESH_SUCCEEDED", snapshot });
        }
      },
      (error: unknown) => {
        if (requestId === requestRef.current) {
          dispatch({
            type: "REFRESH_FAILED",
            message: error instanceof Error ? error.message : "Refresh failed.",
          });
        }
      },
    );
  }, [activeProvider, state.device.phase]);

  const setPreset = useCallback((next: DemoPresetId) => {
    requestRef.current += 1;
    setPresetState(next);
    dispatch({ type: "SCENARIO_CHANGED", snapshot: createDemoSnapshot(new Date(), next) });
  }, []);

  return { state, preset, refresh, setPreset, dispatch };
}

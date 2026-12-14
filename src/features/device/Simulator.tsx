"use client";

import { useCallback, useMemo } from "react";
import { KeyboardHelp } from "../../components/KeyboardHelp";
import { ScenarioPanel } from "../../components/ScenarioPanel";
import type { FinanceProvider } from "../../server/infrastructure/financeProvider";
import type { DemoPresetId } from "../../server/infrastructure/demoData";
import type { Thresholds } from "../../server/domain/health";
import type { SimulatorEvent } from "../../server/domain/device";
import { Device } from "./Device";
import { useSimulator } from "./useSimulator";
import { createHttpFinanceProvider } from "./httpFinanceProvider";
import type { SimulatorMode } from "./mode";

export interface SimulatorProps {
  mode?: SimulatorMode;
  initialPreset?: DemoPresetId;
  provider?: FinanceProvider;
  bootMs?: number;
  holdMs?: number;
  /** How old a snapshot may be before the UI calls it stale. Defaults to five minutes. */
  staleAfterMs?: number;
  /** How often the clock advances; defaults to 30 seconds. */
  tickMs?: number;
  /** Partial thresholds resolved over the defaults. Pass a stable object. */
  thresholds?: Partial<Thresholds>;
}

export function Simulator({
  mode = "demo",
  initialPreset = "healthy",
  provider,
  bootMs,
  holdMs,
  staleAfterMs,
  tickMs,
  thresholds,
}: SimulatorProps) {
  // In live mode the browser talks to GET /api/finance; demo presets are never
  // passed a provider so they cannot mutate live data.
  const resolvedProvider = useMemo(() => {
    if (provider) return provider;
    return mode === "live" ? createHttpFinanceProvider() : undefined;
  }, [mode, provider]);

  const { state, preset, setPreset, refresh, send, freshness } = useSimulator({
    initialPreset,
    provider: resolvedProvider,
    live: mode === "live",
    bootMs,
    staleAfterMs,
    tickMs,
    thresholds,
  });

  const handleEvent = useCallback(
    (event: SimulatorEvent) => {
      if (event.type === "REFRESH_REQUESTED") {
        refresh();
        return;
      }
      send(event);
    },
    [refresh, send],
  );

  return (
    <section className="mx-auto w-full max-w-6xl">
      <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex justify-center">
          <Device
            state={state}
            onEvent={handleEvent}
            holdMs={holdMs}
            freshness={freshness}
            staleAfterMs={staleAfterMs}
          />
        </div>
        <aside className="flex flex-col gap-4">
          <ScenarioPanel
            mode={mode}
            preset={preset}
            onChange={mode === "demo" ? setPreset : () => {}}
            onConnectionLost={() => send({ type: "CONNECTION_LOST", message: "Simulated offline" })}
            onRetry={refresh}
            phase={state.device.phase}
            lastUpdatedAt={state.device.lastUpdatedAt}
            refreshError={state.device.refreshError}
            freshness={freshness}
          />
          <KeyboardHelp />
        </aside>
      </div>
    </section>
  );
}

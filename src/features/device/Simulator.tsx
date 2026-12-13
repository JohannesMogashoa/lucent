"use client";

import { useCallback } from "react";
import { KeyboardHelp } from "../../components/KeyboardHelp";
import { ScenarioPanel } from "../../components/ScenarioPanel";
import type { FinanceProvider } from "../../server/infrastructure/financeProvider";
import type { DemoPresetId } from "../../server/infrastructure/demoData";
import type { Thresholds } from "../../server/domain/health";
import type { SimulatorEvent } from "../../server/domain/device";
import { Device } from "./Device";
import { useSimulator } from "./useSimulator";

export interface SimulatorProps {
  initialPreset?: DemoPresetId;
  provider?: FinanceProvider;
  bootMs?: number;
  holdMs?: number;
  /** Partial thresholds resolved over the defaults. Pass a stable object. */
  thresholds?: Partial<Thresholds>;
}

export function Simulator({
  initialPreset = "healthy",
  provider,
  bootMs,
  holdMs,
  thresholds,
}: SimulatorProps) {
  const { state, preset, setPreset, refresh, send } = useSimulator({
    initialPreset,
    provider,
    bootMs,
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
          <Device state={state} onEvent={handleEvent} holdMs={holdMs} />
        </div>
        <aside className="flex flex-col gap-4">
          <ScenarioPanel
            preset={preset}
            onChange={setPreset}
            onConnectionLost={() => send({ type: "CONNECTION_LOST", message: "Simulated offline" })}
            onRetry={refresh}
            phase={state.device.phase}
            lastUpdatedAt={state.device.lastUpdatedAt}
            refreshError={state.device.refreshError}
          />
          <KeyboardHelp />
        </aside>
      </div>
    </section>
  );
}

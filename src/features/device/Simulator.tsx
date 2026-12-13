"use client";

import { useCallback } from "react";
import { KeyboardHelp } from "../../components/KeyboardHelp";
import { ScenarioPanel } from "../../components/ScenarioPanel";
import type { FinanceProvider } from "../../server/infrastructure/financeProvider";
import type { DemoPresetId } from "../../server/infrastructure/demoData";
import type { SimulatorEvent } from "../../server/domain/device";
import { Device } from "./Device";
import { useSimulator } from "./useSimulator";

export interface SimulatorProps {
  initialPreset?: DemoPresetId;
  provider?: FinanceProvider;
  bootMs?: number;
  holdMs?: number;
}

export function Simulator({ initialPreset = "healthy", provider, bootMs, holdMs }: SimulatorProps) {
  const { state, preset, setPreset, refresh, dispatch } = useSimulator({
    initialPreset,
    provider,
    bootMs,
  });

  const handleEvent = useCallback(
    (event: SimulatorEvent) => {
      if (event.type === "REFRESH_REQUESTED") {
        refresh();
        return;
      }
      dispatch(event);
    },
    [dispatch, refresh],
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
            lastUpdatedAt={state.device.lastUpdatedAt}
            refreshError={state.device.refreshError}
          />
          <KeyboardHelp />
        </aside>
      </div>
    </section>
  );
}

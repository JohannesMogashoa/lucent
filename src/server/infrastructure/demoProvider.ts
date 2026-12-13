import { createDemoSnapshot, type DemoPresetId, type DemoSnapshotOptions } from "./demoData";
import type { FinanceProvider } from "./financeProvider";

const DEMO_DELAY_MS = 350;

export function createDemoProvider(
  preset: DemoPresetId = "healthy",
  options: DemoSnapshotOptions = {},
): FinanceProvider {
  return {
    async getSnapshot(now: Date) {
      await new Promise((resolve) => setTimeout(resolve, DEMO_DELAY_MS));
      return createDemoSnapshot(now, preset, options);
    },
  };
}

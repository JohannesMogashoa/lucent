import { DemoBadge } from "../components/DemoBadge";
import { Simulator } from "../features/device/Simulator";
import type { FinanceSource } from "../server/domain/finance";

export const dynamic = "force-dynamic";

/**
 * Live mode is opt-in at deployment level: INVESTEC_ENVIRONMENT must be set to
 * sandbox or production. Anything else (including an empty value) is demo, so
 * the simulator keeps working with no configuration and credentials never reach
 * the client bundle.
 */
function resolveMode(): "demo" | "live" {
  const environment = process.env.INVESTEC_ENVIRONMENT;
  return environment === "sandbox" || environment === "production" ? "live" : "demo";
}

export default function Home() {
  const mode = resolveMode();
  const source: FinanceSource = mode === "live" ? "investec" : "demo";

  return (
    <main className="mx-auto min-h-dvh w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex items-center justify-between gap-4">
        <div>
          <p className="font-mono text-xs font-semibold tracking-[0.24em]">LUCENT</p>
          <p className="text-muted mt-1 text-sm">Financial companion</p>
        </div>
        <DemoBadge source={source} />
      </header>
      <Simulator mode={mode} />
      <footer className="text-muted mt-6 text-xs">
        {mode === "live"
          ? "Live Investec data · read-only · no money movement"
          : "Demo device · simulated data · no money movement"}
      </footer>
    </main>
  );
}
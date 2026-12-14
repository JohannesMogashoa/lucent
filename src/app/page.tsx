import { DemoBadge } from "../components/DemoBadge";
import { LiveAccessGate } from "../features/device/LiveAccessGate";
import { Simulator } from "../features/device/Simulator";
import { resolveMode } from "../lib/mode";
import type { FinanceSource } from "../server/domain/finance";

/**
 * Live mode is opt-in at deployment level: INVESTEC_ENVIRONMENT must be set to
 * sandbox or production; otherwise (including an empty value) the app is demo.
 *
 * Next 16 Cache Components rejects `export const dynamic = "force-dynamic"` and
 * route segment configs in this project, and an earlier `connection()` + Suspense
 * attempt was also rejected. The page is therefore prerendered: switching to live
 * requires a build (the documented promotion/redeploy path), not just an env edit
 * on a running server.
 */
export default function Home() {
  const mode = resolveMode(process.env);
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
      {mode === "live" ? <LiveAccessGate /> : <Simulator mode="demo" />}
      <footer className="text-muted mt-6 text-xs">
        {mode === "live"
          ? "Live Investec data · read-only · no money movement"
          : "Demo device · simulated data · no money movement"}
      </footer>
    </main>
  );
}

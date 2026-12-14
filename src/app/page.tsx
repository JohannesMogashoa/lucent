import { Suspense } from "react";
import { connection } from "next/server";
import { DemoBadge } from "../components/DemoBadge";
import { Simulator } from "../features/device/Simulator";
import type { FinanceSource } from "../server/domain/finance";

/**
 * Live mode is opt-in at deployment level: INVESTEC_ENVIRONMENT must be set to
 * sandbox or production; otherwise (including an empty value) the app is demo.
 * The flag is read per request, so changing it does not require a rebuild.
 */
function resolveMode(): "demo" | "live" {
  const environment = process.env.INVESTEC_ENVIRONMENT;
  return environment === "sandbox" || environment === "production" ? "live" : "demo";
}

function Skeleton() {
  return (
    <div className="text-muted mt-12 text-center" aria-busy="true">
      Starting device…
    </div>
  );
}

export default function Home() {
  return (
    <main className="mx-auto min-h-dvh w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <Suspense fallback={<Skeleton />}>
        <App />
      </Suspense>
    </main>
  );
}

async function App() {
  // Cache Components: wait for the request so the mode resolves at request time
  // instead of being baked into the build.
  await connection();
  const mode = resolveMode();
  const source: FinanceSource = mode === "live" ? "investec" : "demo";

  return (
    <>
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
    </>
  );
}

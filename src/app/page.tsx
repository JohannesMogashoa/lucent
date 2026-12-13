import { DemoBadge } from "../components/DemoBadge";
import { Simulator } from "../features/device/Simulator";

export default function Home() {
  return (
    <main className="mx-auto min-h-dvh w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex items-center justify-between gap-4">
        <div>
          <p className="font-mono text-xs font-semibold tracking-[0.24em]">LUCENT</p>
          <p className="text-muted mt-1 text-sm">Financial companion</p>
        </div>
        <DemoBadge />
      </header>
      <Simulator />
      <footer className="text-muted mt-6 text-xs">
        Demo device · simulated data · no money movement
      </footer>
    </main>
  );
}

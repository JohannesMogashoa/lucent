import type { DevicePhase } from "../server/domain/device";
import type { DemoPresetId } from "../server/infrastructure/demoData";

const PRESETS: readonly { id: DemoPresetId; label: string; detail: string }[] = [
  { id: "healthy", label: "Healthy", detail: "Green · spending on track" },
  { id: "warning", label: "Spending warning", detail: "Amber · budget at 87%" },
  { id: "critical", label: "Low balance", detail: "Red · R 1,250.00 available" },
  { id: "upcoming-debit", label: "Upcoming debit", detail: "Warning · school fees due tomorrow" },
  {
    id: "savings-milestone",
    label: "Savings milestone",
    detail: "Info · 75% of emergency fund",
  },
];

const isStale = (phase: DevicePhase) => phase === "disconnected" || phase === "reconnecting";

interface ScenarioPanelProps {
  preset: DemoPresetId;
  onChange: (preset: DemoPresetId) => void;
  onConnectionLost: () => void;
  onRetry: () => void;
  phase: DevicePhase;
  lastUpdatedAt: string | null;
  refreshError: string | null;
}

export function ScenarioPanel({
  preset,
  onChange,
  onConnectionLost,
  onRetry,
  phase,
  lastUpdatedAt,
  refreshError,
}: ScenarioPanelProps) {
  const canRetry = isStale(phase);

  return (
    <section className="border-line bg-surface rounded-2xl border p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold">Demo scenarios</h2>
        <span className="text-muted font-mono text-[10px] tracking-[0.16em] uppercase">
          {isStale(phase) ? (phase === "disconnected" ? "Offline" : "Reconnecting") : "Simulated"}
        </span>
      </div>
      <p className="text-muted mt-1 text-xs">Scenario controls, not banking actions.</p>
      <div role="group" aria-label="Choose a demo financial scenario" className="mt-3 grid gap-2">
        {PRESETS.map((item) => (
          <button
            key={item.id}
            type="button"
            data-testid={`scenario-${item.id}`}
            aria-pressed={preset === item.id}
            onClick={() => onChange(item.id)}
            className="border-line bg-paper hover:border-ink rounded-xl border px-3 py-2 text-left transition-colors"
          >
            <span className="block text-sm font-medium">{item.label}</span>
            <span className="text-muted block text-xs">{item.detail}</span>
          </button>
        ))}
      </div>
      <p className="text-muted mt-2 text-[11px]">
        Covers: healthy · spending warning · low balance · upcoming debit · savings milestone · API
        unavailable · reconnect
      </p>
      <button
        type="button"
        data-testid={canRetry ? "reconnect" : "simulate-offline"}
        onClick={canRetry ? onRetry : onConnectionLost}
        className="border-line bg-paper hover:border-ink mt-3 rounded-xl border px-3 py-2 text-left transition-colors"
      >
        <span className="block text-sm font-medium">
          {canRetry ? "Reconnect" : "Simulate connection lost"}
        </span>
        <span className="text-muted block text-xs">
          {canRetry
            ? "Still offline — press to retry and restore current data."
            : "Demo only · shows last-known data as stale."}
        </span>
      </button>
      <p className="text-muted mt-3 font-mono text-[11px]" data-testid="last-updated">
        Last updated:{" "}
        {lastUpdatedAt ? new Date(lastUpdatedAt).toLocaleTimeString("en-ZA") : "not yet"}
      </p>
      {refreshError ? (
        <p role="alert" className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {refreshError}
        </p>
      ) : null}
    </section>
  );
}

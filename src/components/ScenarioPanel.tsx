import type { DevicePhase } from "../server/domain/device";
import type { FreshnessState } from "../server/domain/freshness";
import type { DemoPresetId } from "../server/infrastructure/demoData";
import type { SimulatorMode } from "../features/device/mode";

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
  mode: SimulatorMode;
  preset: DemoPresetId;
  onChange: (preset: DemoPresetId) => void;
  onConnectionLost: () => void;
  onRetry: () => void;
  phase: DevicePhase;
  lastUpdatedAt: string | null;
  refreshError: string | null;
  /** Defaults to `fresh` so direct renders keep working; Simulator always passes it. */
  freshness?: FreshnessState;
}

function freshnessLabelFor(
  phase: DevicePhase,
  freshness: FreshnessState,
  lastUpdatedAt: string | null,
): string {
  if (!lastUpdatedAt) return "No data";
  if (phase === "disconnected" || phase === "reconnecting") return "Stale";
  if (freshness === "stale") return "Stale";
  if (freshness === "unavailable") return "No data";
  return "Fresh";
}

export function ScenarioPanel({
  mode,
  preset,
  onChange,
  onConnectionLost,
  onRetry,
  phase,
  lastUpdatedAt,
  refreshError,
  freshness = "fresh",
}: ScenarioPanelProps) {
  const connectionStale = isStale(phase);
  const ageStale = !connectionStale && freshness === "stale" && lastUpdatedAt !== null;
  const canRetry = connectionStale || freshness === "stale";
  const status =
    mode === "live"
      ? connectionStale
        ? phase === "disconnected"
          ? "Offline"
          : "Reconnecting"
        : ageStale
          ? "Stale"
          : "Live"
      : connectionStale
        ? phase === "disconnected"
          ? "Offline"
          : "Reconnecting"
        : ageStale
          ? "Stale"
          : "Simulated";

  const lastUpdated = lastUpdatedAt
    ? `${new Date(lastUpdatedAt).toLocaleTimeString("en-ZA")} · ${freshnessLabelFor(phase, freshness, lastUpdatedAt)}`
    : "not yet · No data";

  if (mode === "live") {
    return (
      <section className="border-line bg-surface rounded-2xl border p-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-semibold">Live data</h2>
          <span className="text-muted font-mono text-[10px] tracking-[0.16em] uppercase">
            {status}
          </span>
        </div>
        <p className="text-muted mt-1 text-xs">Investec read-only · not a banking action</p>

        <div className="border-line bg-paper mt-3 flex flex-col gap-1 rounded-lg border p-3 text-xs">
          <p>
            Accounts, balances and posted transactions come from the configured Investec
            environment.
          </p>
          <p className="text-muted">
            Scheduled commitments, the monthly budget and the savings target are local settings, not
            bank data.
          </p>
        </div>

        <button
          type="button"
          data-testid="live-refresh"
          onClick={onRetry}
          disabled={!canRetry}
          className="border-line bg-paper hover:border-ink mt-3 rounded-xl border px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className="block text-sm font-medium">Refresh</span>
          <span className="text-muted block text-xs">
            {canRetry
              ? connectionStale
                ? "Still offline — press to retry and restore current data."
                : "Data is older than the threshold — press to refresh and restore current data."
              : "Reload the latest account, balance and transaction data."}
          </span>
        </button>

        <p className="text-muted mt-3 font-mono text-[11px]" data-testid="last-updated">
          Updated: {lastUpdated}
        </p>
        {refreshError ? (
          <p role="alert" className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {refreshError}
          </p>
        ) : null}
      </section>
    );
  }

  return (
    <section className="border-line bg-surface rounded-2xl border p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold">Demo scenarios</h2>
        <span className="text-muted font-mono text-[10px] tracking-[0.16em] uppercase">
          {status}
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
            ? connectionStale
              ? "Still offline — press to retry and restore current data."
              : "Data is older than the threshold — press to refresh and restore current data."
            : "Demo only · shows last-known data as stale."}
        </span>
      </button>
      <p className="text-muted mt-3 font-mono text-[11px]" data-testid="last-updated">
        Updated: {lastUpdated}
      </p>
      {refreshError ? (
        <p role="alert" className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {refreshError}
        </p>
      ) : null}
    </section>
  );
}

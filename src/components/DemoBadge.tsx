import type { FinanceSource } from "../server/domain/finance";

export function DemoBadge({ source }: { source: FinanceSource }) {
  const live = source === "investec";

  return (
    <p className="border-line bg-surface text-muted inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-[11px] tracking-[0.16em] uppercase">
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${live ? "bg-emerald-600" : "bg-amber-500"}`}
      />
      {live ? "Investec data" : "Demo data"}
      <span className="tracking-normal normal-case">
        {live ? "read-only" : "not a live account"}
      </span>
    </p>
  );
}

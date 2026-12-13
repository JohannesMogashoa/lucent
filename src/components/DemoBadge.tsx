export function DemoBadge() {
  return (
    <p className="border-line bg-surface text-muted inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-[11px] tracking-[0.16em] uppercase">
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-amber-500" />
      Demo data
      <span className="tracking-normal normal-case">not a live account</span>
    </p>
  );
}

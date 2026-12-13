const KEYS = [
  ["← / →", "Rotate dial"],
  ["Enter / Space", "Activate focused control"],
  ["R", "Refresh"],
  ["A", "Acknowledge active alert"],
] as const;

export function KeyboardHelp() {
  return (
    <section className="border-line bg-surface rounded-2xl border p-4">
      <h2 className="text-sm font-semibold">Keyboard</h2>
      <dl className="text-muted mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        {KEYS.map(([keys, action]) => (
          <div key={action} className="contents">
            <dt className="text-ink font-mono">{keys}</dt>
            <dd>{action}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

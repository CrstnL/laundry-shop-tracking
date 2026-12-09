/**
 * Ranked horizontal bars in plain HTML (no chart library needed): one hue,
 * the label and value printed in text so nothing relies on color alone.
 */
export function RankBars({
  items,
  empty = "No data yet.",
  format,
}: {
  items: { label: string; value: number; hint?: string }[];
  empty?: string;
  format?: (v: number) => string;
}) {
  if (items.length === 0 || items.every((i) => i.value === 0)) {
    return <p className="text-muted-foreground text-sm">{empty}</p>;
  }
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <ul className="space-y-3">
      {items.map((i) => (
        <li key={i.label} title={i.hint}>
          <div className="mb-1 flex justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{i.label}</span>
            <span className="font-semibold tabular-nums">{format ? format(i.value) : i.value}</span>
          </div>
          <div className="bg-brand-ice h-2 rounded-full">
            <div className="bg-brand-blue h-2 rounded-full" style={{ width: `${Math.max(2, (i.value / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

"use client";

import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/*
 * Single-series time charts. One measure per chart (never two y-axes), one
 * brand hue, thin marks, recessive grid, and a hover tooltip. A visually
 * hidden table carries the same numbers for screen readers.
 */

type Point = { label: string; value: number };

const INK = "#5b6b80";
const GRID = "#e6edf5";

export function TrendChart({
  data,
  kind = "bar",
  format = "count",
  title,
  color = "#2878d8",
}: {
  data: Point[];
  kind?: "bar" | "line";
  format?: "count" | "peso";
  title: string;
  color?: string;
}) {
  const fmt = (v: number) =>
    format === "peso"
      ? new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 }).format(v)
      : String(v);
  const empty = data.every((d) => d.value === 0);

  const axes = (
    <>
      <CartesianGrid vertical={false} stroke={GRID} />
      <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: INK, fontSize: 12 }} minTickGap={12} />
      <YAxis
        tickLine={false}
        axisLine={false}
        width={format === "peso" ? 64 : 32}
        allowDecimals={false}
        tick={{ fill: INK, fontSize: 12 }}
        tickFormatter={(v: number) => (format === "peso" && v >= 1000 ? `₱${Math.round(v / 1000)}k` : fmt(v))}
      />
      <Tooltip
        cursor={kind === "bar" ? { fill: "#eef4fb" } : { stroke: "#9fb3c8", strokeWidth: 1 }}
        formatter={(v) => [fmt(Number(v)), title]}
        contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", fontSize: 13 }}
      />
    </>
  );

  return (
    <figure className="relative">
      <div className="h-56 w-full" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          {kind === "bar" ? (
            <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap={4}>
              {axes}
              <Bar dataKey="value" fill={color} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
            </BarChart>
          ) : (
            <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              {axes}
              <Line dataKey="value" stroke={color} strokeWidth={2} dot={false} activeDot={{ r: 4 }} type="monotone" isAnimationActive={false} />
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>
      {empty && (
        <p className="text-muted-foreground absolute inset-0 grid place-items-center text-sm">No data in this period yet.</p>
      )}
      <table className="sr-only">
        <caption>{title}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <th scope="row">{d.label}</th>
              <td>{fmt(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

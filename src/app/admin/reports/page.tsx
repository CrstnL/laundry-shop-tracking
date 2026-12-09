import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, Ban, Coins, Download, Package, Undo2, WalletCards } from "lucide-react";
import { RankBars } from "@/components/charts/rank-bars";
import { TrendChart } from "@/components/charts/trend-chart";
import { FormMessage } from "@/components/forms/form-message";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { Section } from "@/components/orders/order-sections";
import { OrderStatusBadge } from "@/components/orders/status-badge";
import { Button } from "@/components/ui/button";
import { getReport, readRange } from "@/lib/data/reports";
import { formatDate, formatPeso, formatQuantity, manilaToday } from "@/lib/utils";
import { ORDER_STATUS_LABELS, type OrderStatus } from "@/types";

export const metadata: Metadata = { title: "Reports" };

function presets() {
  const today = manilaToday();
  return [
    { label: "Today", from: today, to: today },
    { label: "Last 7 days", from: manilaToday(-6), to: today },
    { label: "This month", from: `${today.slice(0, 8)}01`, to: today },
    { label: "Last 30 days", from: manilaToday(-29), to: today },
    { label: "This year", from: `${today.slice(0, 4)}-01-01`, to: today },
  ];
}

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { from, to } = readRange(await searchParams);
  const { report: r, error } = await getReport(from, to);

  return (
    <>
      <PageHeader
        title="Reports"
        description={`${formatDate(`${from}T00:00:00+08:00`)} to ${formatDate(`${to}T00:00:00+08:00`)}. Revenue counts verified payments only.`}
        actions={
          <Button asChild variant="outline">
            <a href={`/admin/reports/export?from=${from}&to=${to}`}>
              <Download aria-hidden /> Export CSV
            </a>
          </Button>
        }
      />
      <form method="get" className="mb-6 flex flex-wrap items-end gap-3 rounded-2xl bg-white p-4 shadow-sm">
        <label className="text-sm">
          <span className="text-muted-foreground mb-1 block text-xs">From</span>
          <input type="date" name="from" defaultValue={from} className="border-input h-10 rounded-md border px-2" />
        </label>
        <label className="text-sm">
          <span className="text-muted-foreground mb-1 block text-xs">To</span>
          <input type="date" name="to" defaultValue={to} className="border-input h-10 rounded-md border px-2" />
        </label>
        <Button type="submit">Apply</Button>
        <div className="flex flex-wrap gap-1">
          {presets().map((p) => (
            <Button key={p.label} asChild size="sm" variant={p.from === from && p.to === to ? "secondary" : "ghost"}>
              <Link href={`/admin/reports?from=${p.from}&to=${p.to}`}>{p.label}</Link>
            </Button>
          ))}
        </div>
      </form>

      {error || !r ? (
        <FormMessage message="Could not build the report. Please refresh." />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <StatCard label="Orders" value={r.totals.orders} icon={Package} />
            <StatCard label="Completed (released)" value={r.totals.completed} icon={BadgeCheck} />
            <StatCard label="Cancelled" value={r.totals.cancelled} icon={Ban} />
            <StatCard label="Collected" value={formatPeso(r.totals.collected)} icon={Coins} hint="Verified payments, net of refunds" />
            <StatCard label="Refunded" value={formatPeso(r.totals.refunded)} icon={Undo2} />
            <StatCard label="Outstanding now" value={formatPeso(r.totals.outstanding)} icon={WalletCards} hint="All open orders" />
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-2">
            <Section title="Orders per day">
              <TrendChart title="Orders" data={r.daily.map((d) => ({ label: d.day.slice(5).replace("-", "/"), value: d.orders }))} />
            </Section>
            <Section title="Revenue per day">
              <TrendChart
                title="Verified revenue"
                kind="line"
                format="peso"
                data={r.daily.map((d) => ({ label: d.day.slice(5).replace("-", "/"), value: Number(d.revenue) }))}
              />
            </Section>
            <Section title="Completion">
              <RankBars
                items={Object.entries(r.status_distribution).map(([s, n]) => ({ label: ORDER_STATUS_LABELS[s as OrderStatus] ?? s, value: Number(n) }))}
                empty="No orders in this period."
              />
              {r.totals.orders > 0 && (
                <p className="text-muted-foreground mt-3 text-sm">
                  Completion rate: {Math.round((r.totals.completed / r.totals.orders) * 100)}% of orders created in this period were
                  released.
                </p>
              )}
            </Section>
            <Section title="Service popularity">
              {r.services.length === 0 ? (
                <p className="text-muted-foreground text-sm">No orders in this period.</p>
              ) : (
                <div className="relative overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-muted-foreground text-left text-xs uppercase">
                      <tr>
                        <th className="py-2">Service</th>
                        <th className="py-2 text-right">Orders</th>
                        <th className="py-2 text-right">Quantity</th>
                        <th className="py-2 text-right">Sales</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {r.services.map((s) => (
                        <tr key={s.name}>
                          <td className="py-2">{s.name}</td>
                          <td className="py-2 text-right tabular-nums">{s.order_count}</td>
                          <td className="py-2 text-right tabular-nums">{formatQuantity(Number(s.quantity), s.pricing_unit)}</td>
                          <td className="py-2 text-right tabular-nums">{formatPeso(s.sales)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Section>
          </div>

          <div className="mt-6">
            <Section title="Staff productivity">
              {r.staff.length === 0 ? (
                <p className="text-muted-foreground text-sm">No active staff accounts.</p>
              ) : (
                <div className="relative overflow-x-auto">
                  <table className="w-full min-w-[36rem] text-sm">
                    <thead className="text-muted-foreground text-left text-xs uppercase">
                      <tr>
                        <th className="py-2">Staff</th>
                        <th className="py-2 text-right">Active orders now</th>
                        <th className="py-2 text-right">Bags received</th>
                        <th className="py-2 text-right">Processing steps</th>
                        <th className="py-2 text-right">Quality checks</th>
                        <th className="py-2 text-right">Orders completed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {r.staff.map((s) => (
                        <tr key={s.full_name}>
                          <td className="py-2">{s.full_name}</td>
                          <td className="py-2 text-right tabular-nums">{s.active_orders}</td>
                          <td className="py-2 text-right tabular-nums">{s.bags_received}</td>
                          <td className="py-2 text-right tabular-nums">{s.processing_steps}</td>
                          <td className="py-2 text-right tabular-nums">{s.quality_checks}</td>
                          <td className="py-2 text-right tabular-nums">{s.orders_completed}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Section>
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-2">
            <Section title="Outstanding balances">
              {r.outstanding.length === 0 ? (
                <p className="text-muted-foreground text-sm">No unpaid balances.</p>
              ) : (
                <ul className="divide-y">
                  {r.outstanding.map((o) => (
                    <li key={o.order_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                      <div>
                        <Link href={`/admin/orders/${o.order_id}`} className="font-mono font-medium hover:underline">
                          {o.reference_no}
                        </Link>
                        <p className="text-muted-foreground text-xs">{o.customer}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <OrderStatusBadge status={o.status} />
                        <span className="font-semibold tabular-nums">{formatPeso(o.balance)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
            <Section title="Cancelled orders">
              {r.cancelled.length === 0 ? (
                <p className="text-muted-foreground text-sm">No cancelled orders in this period.</p>
              ) : (
                <ul className="divide-y">
                  {r.cancelled.map((c) => (
                    <li key={c.reference_no} className="py-2 text-sm">
                      <p className="font-mono font-medium">{c.reference_no}</p>
                      <p className="text-muted-foreground text-xs">
                        {c.customer} · {formatDate(c.created_at)}
                      </p>
                      {c.reason && <p className="text-xs">Reason: {c.reason}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>
        </>
      )}
    </>
  );
}

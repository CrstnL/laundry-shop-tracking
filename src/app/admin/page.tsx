import type { Metadata } from "next";
import Link from "next/link";
import {
  AlarmClock,
  BadgeCheck,
  CircleCheck,
  ClipboardList,
  Coins,
  Hourglass,
  Inbox,
  Package,
  PlusCircle,
  TriangleAlert,
  WalletCards,
} from "lucide-react";
import { RankBars } from "@/components/charts/rank-bars";
import { TrendChart } from "@/components/charts/trend-chart";
import { FormMessage } from "@/components/forms/form-message";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { Section } from "@/components/orders/order-sections";
import { OrdersTable } from "@/components/orders/orders-table";
import { OrderStatusBadge, PaymentRecordBadge } from "@/components/orders/status-badge";
import { Button } from "@/components/ui/button";
import { listOrders } from "@/lib/data/orders";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime, formatPeso, isoFromNow, manilaToday } from "@/lib/utils";
import {
  ACTIVE_STATUSES,
  ORDER_STATUS_LABELS,
  ORDER_STATUSES,
  PAYMENT_METHOD_LABELS,
  type AdminDashboardSummary,
  type AdminReport,
  type PaymentMethod,
} from "@/types";

export const metadata: Metadata = { title: "Admin dashboard" };

const MONTHS = 6;

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ message?: string }> }) {
  const { message } = await searchParams;
  const supabase = await createClient();
  const today = manilaToday();
  const [y, m] = today.split("-").map(Number);
  const firstMonth = new Date(Date.UTC(y, m - MONTHS, 1)).toISOString().slice(0, 10);
  const now = isoFromNow();
  const soon = isoFromNow(24 * 3600 * 1000);

  // Every figure comes from SQL over real rows; both functions refuse non-admins.
  const [summaryRes, reportRes, recent, nearDeadline, payments, overdue] = await Promise.all([
    supabase.rpc("get_admin_dashboard_summary"),
    supabase.rpc("get_admin_report", { p_from: firstMonth, p_to: today }),
    listOrders({ page: 1 }),
    supabase
      .from("orders")
      .select("id, reference_no, status, estimated_completion, customer:profiles!orders_customer_id_fkey(full_name)")
      .in("status", ACTIVE_STATUSES.filter((s) => s !== "submitted"))
      .not("estimated_completion", "is", null)
      .lte("estimated_completion", soon)
      .order("estimated_completion")
      .limit(6),
    supabase
      .from("payments")
      .select("id, amount, method, status, payment_type, paid_at, order:orders(id, reference_no)")
      .order("paid_at", { ascending: false })
      .limit(6),
    supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .in("status", ACTIVE_STATUSES)
      .lt("estimated_completion", now),
  ]);
  const s = summaryRes.data as unknown as AdminDashboardSummary | null;
  const report = reportRes.data as unknown as AdminReport | null;

  // Charts: last 14 days (daily) and last 6 months (monthly) from the same report rows.
  const daily = report?.daily ?? [];
  const last14 = daily.slice(-14).map((d) => ({ label: d.day.slice(5).replace("-", "/"), orders: d.orders, revenue: d.revenue }));
  const monthly = new Map<string, { orders: number; revenue: number }>();
  for (const d of daily) {
    const key = d.day.slice(0, 7);
    const cur = monthly.get(key) ?? { orders: 0, revenue: 0 };
    monthly.set(key, { orders: cur.orders + d.orders, revenue: cur.revenue + Number(d.revenue) });
  }
  const monthLabel = (k: string) =>
    new Intl.DateTimeFormat("en-PH", { month: "short", timeZone: "UTC" }).format(new Date(`${k}-01T00:00:00Z`));
  const months = [...monthly.entries()].map(([k, v]) => ({ label: monthLabel(k), ...v }));

  const alerts = s
    ? [
        s.pending_acceptance > 0 && {
          text: `${s.pending_acceptance} order(s) waiting for acceptance`,
          href: "/admin/orders?status=submitted",
        },
        s.payments_to_verify > 0 && {
          text: `${s.payments_to_verify} payment(s) waiting for verification`,
          href: "/admin/payments?status=pending",
        },
        (overdue.count ?? 0) > 0 && { text: `${overdue.count} active order(s) past their estimated completion`, href: "/admin/orders?status=active" },
        s.on_hold > 0 && { text: `${s.on_hold} order(s) on hold`, href: "/admin/orders?status=on_hold" },
      ].filter((a): a is { text: string; href: string } => Boolean(a))
    : [];

  return (
    <>
      {message === "password-updated" && (
        <div className="mb-4">
          <FormMessage ok message="Your password was updated." />
        </div>
      )}
      <PageHeader
        title="Shop overview"
        description="Live figures from the database. Revenue counts verified payments only."
        actions={
          <Button asChild>
            <Link href="/admin/orders/new">
              <PlusCircle aria-hidden /> Walk-in order
            </Link>
          </Button>
        }
      />
      {summaryRes.error || !s ? (
        <FormMessage message="Could not load the dashboard summary. Please refresh." />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Total orders" value={s.total_orders} icon={Package} />
            <StatCard label="Orders today" value={s.orders_today} icon={Inbox} />
            <StatCard label="Pending acceptance" value={s.pending_acceptance} icon={Hourglass} />
            <StatCard label="In process" value={s.in_process} icon={ClipboardList} />
            <StatCard label="Ready for release" value={s.ready_for_release} icon={CircleCheck} />
            <StatCard label="Completed (released)" value={s.completed_orders} icon={BadgeCheck} />
            <StatCard
              label="Revenue collected"
              value={formatPeso(s.revenue_total)}
              icon={Coins}
              hint={`Today ${formatPeso(s.revenue_today)} · verified only`}
            />
            <StatCard
              label="Outstanding balance"
              value={formatPeso(s.outstanding_balance)}
              icon={WalletCards}
              hint={`${s.payments_to_verify} payment(s) to verify`}
            />
          </div>

          {alerts.length > 0 && (
            <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <p className="mb-2 flex items-center gap-2 font-semibold text-amber-900">
                <TriangleAlert className="size-4" aria-hidden /> Needs attention
              </p>
              <ul className="space-y-1 text-sm">
                {alerts.map((a) => (
                  <li key={a.href}>
                    <Link href={a.href} className="text-amber-900 underline-offset-2 hover:underline">
                      {a.text}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-6 grid gap-6 xl:grid-cols-2">
            <Section title="Orders per day (last 14 days)">
              <TrendChart title="Orders" data={last14.map((d) => ({ label: d.label, value: d.orders }))} />
            </Section>
            <Section title="Revenue per day (last 14 days)">
              <TrendChart
                title="Verified revenue"
                kind="line"
                format="peso"
                data={last14.map((d) => ({ label: d.label, value: Number(d.revenue) }))}
              />
            </Section>
            <Section title={`Orders per month (last ${MONTHS})`}>
              <TrendChart title="Orders" data={months.map((d) => ({ label: d.label, value: d.orders }))} color="#26a6b5" />
            </Section>
            <Section title={`Revenue per month (last ${MONTHS})`}>
              <TrendChart
                title="Verified revenue"
                format="peso"
                data={months.map((d) => ({ label: d.label, value: d.revenue }))}
                color="#26a6b5"
              />
            </Section>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <Section title="Orders by status">
              <RankBars
                items={ORDER_STATUSES.map((st) => ({ label: ORDER_STATUS_LABELS[st], value: s.orders_by_status[st] ?? 0 })).filter(
                  (i) => i.value > 0,
                )}
                empty="No orders yet."
              />
            </Section>
            <Section title="Popular services">
              <RankBars items={s.popular_services.map((p) => ({ label: p.name, value: p.order_count }))} empty="No orders yet." />
            </Section>
            <Section title="Staff workload (active orders)">
              <RankBars
                items={s.staff_workload.map((w) => ({ label: w.full_name, value: w.active_orders }))}
                empty="No active staff assignments."
              />
            </Section>
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-2">
            <Section
              title="Near or past deadline"
              icon={AlarmClock}
              actions={
                <Button asChild variant="ghost" size="sm">
                  <Link href="/admin/orders?status=active">All active</Link>
                </Button>
              }
            >
              {(nearDeadline.data ?? []).length === 0 ? (
                <p className="text-muted-foreground text-sm">No active orders are due within 24 hours.</p>
              ) : (
                <ul className="divide-y">
                  {nearDeadline.data!.map((o) => {
                    const late = o.estimated_completion! < now;
                    return (
                      <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                        <div>
                          <Link href={`/admin/orders/${o.id}`} className="font-mono font-medium hover:underline">
                            {o.reference_no}
                          </Link>
                          <p className="text-muted-foreground text-xs">{o.customer?.full_name}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={late ? "text-destructive text-xs font-semibold" : "text-xs"}>
                            {late ? "Overdue · " : "Due "}
                            {formatDateTime(o.estimated_completion)}
                          </span>
                          <OrderStatusBadge status={o.status} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Section>
            <Section
              title="Recent payments"
              icon={Coins}
              actions={
                <Button asChild variant="ghost" size="sm">
                  <Link href="/admin/payments">All payments</Link>
                </Button>
              }
            >
              {(payments.data ?? []).length === 0 ? (
                <p className="text-muted-foreground text-sm">No payments recorded yet.</p>
              ) : (
                <ul className="divide-y">
                  {payments.data!.map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                      <div>
                        <Link href={`/admin/orders/${p.order?.id}`} className="font-mono font-medium hover:underline">
                          {p.order?.reference_no}
                        </Link>
                        <p className="text-muted-foreground text-xs">
                          {p.payment_type === "refund" ? "Refund · " : ""}
                          {PAYMENT_METHOD_LABELS[p.method as PaymentMethod]} · {formatDateTime(p.paid_at)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold tabular-nums">
                          {p.payment_type === "refund" ? "−" : ""}
                          {formatPeso(p.amount)}
                        </span>
                        <PaymentRecordBadge status={p.status} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>

          <div className="mt-6">
            <Section
              title="Recent orders"
              icon={Package}
              actions={
                <Button asChild variant="ghost" size="sm">
                  <Link href="/admin/orders">All orders</Link>
                </Button>
              }
            >
              <OrdersTable rows={recent.rows.slice(0, 6)} hrefFor={(id) => `/admin/orders/${id}`} showCustomer />
            </Section>
          </div>
        </>
      )}
    </>
  );
}

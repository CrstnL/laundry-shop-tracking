import type { Metadata } from "next";
import { CircleCheck, ClipboardList, PauseCircle, Scale, ShieldCheck, Shirt, Timer } from "lucide-react";
import { FormMessage } from "@/components/forms/form-message";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import Link from "next/link";
import { AlarmClock } from "lucide-react";
import { Section } from "@/components/orders/order-sections";
import { OrdersTable } from "@/components/orders/orders-table";
import { OrderStatusBadge } from "@/components/orders/status-badge";
import { Button } from "@/components/ui/button";
import { getCurrentProfile } from "@/lib/auth";
import { listOrders } from "@/lib/data/orders";
import { formatDateTime, isoFromNow } from "@/lib/utils";
import { ACTIVE_STATUSES } from "@/types";
import { createClient } from "@/lib/supabase/server";
import type { StaffDashboardSummary } from "@/types";

export const metadata: Metadata = { title: "Staff dashboard" };

const EMPTY: StaffDashboardSummary = {
  assigned_active: 0, to_receive: 0, processing: 0, quality_check: 0, ready: 0, on_hold: 0, completed_today: 0,
};

export default async function StaffDashboard({
  searchParams,
}: {
  searchParams: Promise<{ message?: string }>;
}) {
  const profile = (await getCurrentProfile())!;
  const supabase = await createClient();
  const { message } = await searchParams;

  // SQL function public.get_staff_dashboard_summary(): counts ONLY orders assigned to this staff member.
  const now = isoFromNow();
  // RLS returns only orders assigned to this staff member.
  const [{ data, error }, active, urgent] = await Promise.all([
    supabase.rpc("get_staff_dashboard_summary"),
    listOrders({ page: 1, status: "active" }),
    supabase
      .from("orders")
      .select("id, reference_no, status, estimated_completion, customer:profiles!orders_customer_id_fkey(full_name)")
      .in("status", ACTIVE_STATUSES)
      .lte("estimated_completion", isoFromNow(24 * 3600 * 1000))
      .order("estimated_completion")
      .limit(8),
  ]);
  const s = (data as unknown as StaffDashboardSummary | null) ?? EMPTY;

  return (
    <>
      {message === "password-updated" && (
        <div className="mb-4">
          <FormMessage ok message="Your password was updated." />
        </div>
      )}
      <PageHeader
        title={`Good day, ${profile.full_name.split(" ")[0]}`}
        description="Your assigned laundry work at a glance."
      />
      {error && <FormMessage message="Could not load your summary. Please refresh." />}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Active assigned orders" value={s.assigned_active} icon={ClipboardList} />
        <StatCard label="To receive / weigh" value={s.to_receive} icon={Scale} />
        <StatCard label="Processing" value={s.processing} icon={Shirt} />
        <StatCard label="Quality check" value={s.quality_check} icon={ShieldCheck} />
        <StatCard label="Ready for release" value={s.ready} icon={CircleCheck} />
        <StatCard label="On hold" value={s.on_hold} icon={PauseCircle} />
        <StatCard label="Completed today" value={s.completed_today} icon={Timer} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Section title="Urgent or delayed" icon={AlarmClock}>
          {(urgent.data ?? []).length === 0 ? (
            <p className="text-muted-foreground text-sm">Nothing due within the next 24 hours.</p>
          ) : (
            <ul className="divide-y">
              {urgent.data!.map((o) => {
                const late = (o.estimated_completion ?? "") < now;
                return (
                  <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                    <div>
                      <Link href={`/staff/orders/${o.id}`} className="font-mono font-medium hover:underline">
                        {o.reference_no}
                      </Link>
                      <p className={late ? "text-destructive text-xs font-semibold" : "text-muted-foreground text-xs"}>
                        {late ? "Delayed, was due " : "Due "}
                        {formatDateTime(o.estimated_completion)}
                      </p>
                    </div>
                    <OrderStatusBadge status={o.status} />
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
        <Section
          title="My active orders"
          icon={ClipboardList}
          actions={
            <Button asChild size="sm" variant="ghost">
              <Link href="/staff/orders">All assigned</Link>
            </Button>
          }
        >
          {active.rows.length ? (
            <OrdersTable rows={active.rows.slice(0, 6)} hrefFor={(id) => `/staff/orders/${id}`} showCustomer />
          ) : (
            <p className="text-muted-foreground text-sm">No orders are assigned to you right now.</p>
          )}
        </Section>
      </div>
    </>
  );
}

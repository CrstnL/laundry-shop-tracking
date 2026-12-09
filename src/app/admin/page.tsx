import type { Metadata } from "next";
import {
  CircleCheck,
  ClipboardList,
  Hourglass,
  Inbox,
  PauseCircle,
  Wallet,
  WalletCards,
  Coins,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormMessage } from "@/components/forms/form-message";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { createClient } from "@/lib/supabase/server";
import { formatPeso } from "@/lib/utils";
import { ORDER_STATUS_LABELS, ORDER_STATUSES, type AdminDashboardSummary } from "@/types";

export const metadata: Metadata = { title: "Admin dashboard" };

export default async function AdminDashboard({
  searchParams,
}: {
  searchParams: Promise<{ message?: string }>;
}) {
  const supabase = await createClient();
  const { message } = await searchParams;

  // SQL function public.get_admin_dashboard_summary(): every number is computed
  // from real rows in the database (no mock values). It refuses non-admins.
  const { data, error } = await supabase.rpc("get_admin_dashboard_summary");
  const s = data as unknown as AdminDashboardSummary | null;

  return (
    <>
      {message === "password-updated" && (
        <div className="mb-4">
          <FormMessage ok message="Your password was updated." />
        </div>
      )}
      <PageHeader title="Shop overview" description="Live figures from the database." />
      {error || !s ? (
        <FormMessage message="Could not load the dashboard summary. Please refresh." />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Orders today" value={s.orders_today} icon={Inbox} />
            <StatCard label="Waiting for acceptance" value={s.pending_acceptance} icon={Hourglass} />
            <StatCard label="In process" value={s.in_process} icon={ClipboardList} />
            <StatCard label="Ready for release" value={s.ready_for_release} icon={CircleCheck} />
            <StatCard label="On hold" value={s.on_hold} icon={PauseCircle} />
            <StatCard label="Revenue today" value={formatPeso(s.revenue_today)} icon={Coins} />
            <StatCard
              label="Revenue this period"
              value={formatPeso(s.revenue_in_period)}
              icon={Wallet}
              hint={`${s.period.from} to ${s.period.to}`}
            />
            <StatCard
              label="Outstanding balance"
              value={formatPeso(s.outstanding_balance)}
              icon={WalletCards}
              hint={`${s.payments_to_verify} payment(s) to verify`}
            />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <Card className="rounded-2xl border-0 shadow-sm">
              <CardHeader>
                <CardTitle>Orders by status</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="divide-y text-sm">
                  {ORDER_STATUSES.map((status) => (
                    <li key={status} className="flex justify-between py-2">
                      <span>{ORDER_STATUS_LABELS[status]}</span>
                      <span className="font-semibold">{s.orders_by_status[status] ?? 0}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
            <Card className="rounded-2xl border-0 shadow-sm">
              <CardHeader>
                <CardTitle>Most ordered services</CardTitle>
              </CardHeader>
              <CardContent>
                {s.popular_services.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No orders yet.</p>
                ) : (
                  <ol className="divide-y text-sm">
                    {s.popular_services.map((svc, i) => (
                      <li key={svc.name} className="flex justify-between py-2">
                        <span>
                          {i + 1}. {svc.name}
                        </span>
                        <span className="font-semibold">{svc.order_count} orders</span>
                      </li>
                    ))}
                  </ol>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </>
  );
}

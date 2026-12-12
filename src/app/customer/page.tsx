import type { Metadata } from "next";
import Link from "next/link";
import { Bell, Clock, Package, PackageCheck, PlusCircle, WashingMachine } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { FormMessage } from "@/components/forms/form-message";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { OrdersTable } from "@/components/orders/orders-table";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { listOrders } from "@/lib/data/orders";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils";
import { IN_PROCESS_STATUSES } from "@/types";

export const metadata: Metadata = { title: "My dashboard" };

export default async function CustomerDashboard({
  searchParams,
}: {
  searchParams: Promise<{ message?: string }>;
}) {
  // Layouts and pages render in parallel, so check here too instead of assuming the layout ran first.
  const profile = await requireRole(["customer"]);
  const supabase = await createClient();
  const { message } = await searchParams;

  // RLS returns ONLY this customer's orders and notifications.
  const [{ data: statuses }, recent, { data: notes }] = await Promise.all([
    supabase.from("orders").select("status"),
    listOrders({ page: 1 }),
    supabase
      .from("notifications")
      .select("id, title, message, created_at, order_id")
      .eq("is_read", false)
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  const all = statuses ?? [];
  const count = (list: string[]) => all.filter((o) => list.includes(o.status)).length;

  return (
    <>
      {message === "password-updated" && (
        <div className="mb-4">
          <FormMessage ok message="Your password was updated." />
        </div>
      )}
      <PageHeader
        title={`Hi, ${profile.full_name.split(" ")[0]}!`}
        description="Here's what's happening with your laundry."
        actions={
          <Button asChild size="lg" className="bg-gradient-to-r from-brand-blue to-brand-sky shadow-md shadow-brand-sky/30">
            <Link href="/customer/orders/new">
              <PlusCircle aria-hidden /> Place a new order
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total orders" value={all.length} icon={Package} />
        <StatCard label="Pending acceptance" value={count(["submitted"])} icon={Clock} />
        <StatCard label="Being processed" value={count([...IN_PROCESS_STATUSES, "on_hold"])} icon={WashingMachine} />
        <StatCard label="Ready for pickup" value={count(["ready_for_pickup", "out_for_delivery"])} icon={PackageCheck} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_340px]">
        <section aria-labelledby="recent-orders" className="min-w-0">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="recent-orders" className="text-lg font-bold">
              Recent orders
            </h2>
            {recent.total > 0 && (
              <Link href="/customer/orders" className="text-sm font-medium text-brand-blue hover:underline">
                View all
              </Link>
            )}
          </div>
          {recent.rows.length ? (
            <OrdersTable rows={recent.rows.slice(0, 5)} hrefFor={(id) => `/customer/orders/${id}`} />
          ) : (
            <EmptyState
              icon={Package}
              title="No orders yet"
              description="Choose a service and submit your first laundry order."
            >
              <Button asChild>
                <Link href="/customer/orders/new">Place an order</Link>
              </Button>
            </EmptyState>
          )}
        </section>

        <Card className="h-fit rounded-2xl border-0 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Bell className="size-5 text-brand-blue" aria-hidden /> New notifications
            </CardTitle>
            <Link href="/notifications" className="text-sm font-medium text-brand-blue hover:underline">
              All
            </Link>
          </CardHeader>
          <CardContent>
            {notes && notes.length ? (
              <ul className="space-y-3">
                {notes.map((n) => (
                  <li key={n.id} className="rounded-xl bg-brand-ice/50 p-3">
                    <p className="text-sm font-semibold text-brand-navy">{n.title}</p>
                    <p className="text-sm text-muted-foreground">{n.message}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(n.created_at)}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">You&apos;re all caught up.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

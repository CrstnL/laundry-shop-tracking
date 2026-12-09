import type { Metadata } from "next";
import Link from "next/link";
import { Bell, Package, Sparkles, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormMessage } from "@/components/forms/form-message";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime, formatPeso } from "@/lib/utils";
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS, type OrderStatus, type PaymentStatus } from "@/types";

export const metadata: Metadata = { title: "My dashboard" };

export default async function CustomerDashboard({
  searchParams,
}: {
  searchParams: Promise<{ message?: string }>;
}) {
  const profile = (await getCurrentProfile())!; // layout already guaranteed a customer
  const supabase = await createClient();
  const { message } = await searchParams;

  // RLS returns ONLY this customer's rows — no "where customer_id = ..." needed,
  // but we add it anyway to make the intent obvious.
  const [{ data: orders }, { count: unread }] = await Promise.all([
    supabase
      .from("order_financials")
      .select("order_id, reference_no, order_status, payment_status, total_due, balance, created_at")
      .eq("customer_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("recipient_id", profile.id)
      .eq("is_read", false),
  ]);

  const active = (orders ?? []).filter((o) => !["released", "cancelled"].includes(o.order_status ?? ""));
  const balance = (orders ?? []).reduce((sum, o) => sum + Number(o.balance ?? 0), 0);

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
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Active orders" value={active.length} icon={Package} />
        <StatCard label="Balance due (recent orders)" value={formatPeso(balance)} icon={Wallet} />
        <StatCard label="Unread notifications" value={unread ?? 0} icon={Bell} />
      </div>

      <Card className="mt-6 rounded-2xl border-0 shadow-sm">
        <CardHeader>
          <CardTitle>Recent orders</CardTitle>
        </CardHeader>
        <CardContent>
          {orders && orders.length > 0 ? (
            <ul className="divide-y">
              {orders.map((o) => (
                <li key={o.order_id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <p className="font-semibold text-brand-navy">{o.reference_no}</p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(o.created_at)}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">{ORDER_STATUS_LABELS[o.order_status as OrderStatus]}</Badge>
                    <Badge variant="outline">{PAYMENT_STATUS_LABELS[o.payment_status as PaymentStatus]}</Badge>
                    <span className="text-sm font-semibold">{formatPeso(o.total_due)}</span>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-col items-center gap-2 py-8 text-center text-muted-foreground">
              <Sparkles className="size-8 text-brand-sky" aria-hidden />
              <p>No orders yet. Ordering opens in the next release.</p>
              <Link href="/#services" className="text-sm font-semibold text-brand-blue hover:underline">
                See services and prices
              </Link>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}

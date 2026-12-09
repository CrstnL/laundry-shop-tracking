import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CircleCheck } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { OrderWorkspace } from "@/components/orders/order-workspace";
import { OrderStatusBadge } from "@/components/orders/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getOrderDetail, getOrderWorkData } from "@/lib/data/orders";
import { createClient } from "@/lib/supabase/server";
import type { AdminDashboardSummary } from "@/types";

export const metadata: Metadata = { title: "Manage order" };

export default async function AdminOrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const detail = await getOrderDetail(id);
  if (!detail) notFound();
  const supabase = await createClient();
  const [work, { data: services }, { data: staff }, summary] = await Promise.all([
    getOrderWorkData(id),
    supabase.from("services").select("id, name").eq("is_active", true).order("name"),
    supabase.from("profiles").select("id, full_name").eq("role", "staff").eq("is_active", true).order("full_name"),
    supabase.rpc("get_admin_dashboard_summary"),
  ]);
  const workload = (summary.data as unknown as AdminDashboardSummary | null)?.staff_workload ?? [];
  const staffWithLoad = (staff ?? []).map((s) => ({
    ...s,
    active_orders: workload.find((w) => w.id === s.id)?.active_orders ?? 0,
  }));

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-3 -ml-2">
        <Link href="/admin/orders">
          <ArrowLeft aria-hidden /> All orders
        </Link>
      </Button>
      <PageHeader
        title={`Order ${detail.order.reference_no}`}
        description={`${detail.customer?.full_name ?? "Customer"} · manage intake, pricing, staff, status and payments.`}
        actions={<OrderStatusBadge status={detail.order.status} className="text-sm" />}
      />
      {sp.created === "1" && (
        <Alert className="border-brand-sky/40 bg-brand-sky/10 mb-6">
          <CircleCheck className="text-brand-sky" />
          <AlertTitle>Walk-in order created</AlertTitle>
          <AlertDescription>
            <p>
              Reference <strong className="font-mono">{detail.order.reference_no}</strong>. Accept it, then receive and weigh the bags.
            </p>
          </AlertDescription>
        </Alert>
      )}
      <OrderWorkspace detail={detail} work={work} role="admin" services={services ?? []} staff={staffWithLoad} />
    </>
  );
}

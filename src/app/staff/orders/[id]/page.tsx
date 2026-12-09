import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { OrderWorkspace } from "@/components/orders/order-workspace";
import { OrderStatusBadge } from "@/components/orders/status-badge";
import { Button } from "@/components/ui/button";
import { getOrderDetail, getOrderWorkData } from "@/lib/data/orders";

export const metadata: Metadata = { title: "Work on order" };

export default async function StaffOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // RLS hides orders that are not assigned to this staff member → 404.
  const detail = await getOrderDetail(id);
  if (!detail) notFound();
  const work = await getOrderWorkData(id);
  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-3 -ml-2">
        <Link href="/staff/orders">
          <ArrowLeft aria-hidden /> Assigned orders
        </Link>
      </Button>
      <PageHeader
        title={`Order ${detail.order.reference_no}`}
        description={`${detail.customer?.full_name ?? "Customer"} · receive, process, check quality and update the status.`}
        actions={<OrderStatusBadge status={detail.order.status} className="text-sm" />}
      />
      <OrderWorkspace detail={detail} work={work} role="staff" />
    </>
  );
}

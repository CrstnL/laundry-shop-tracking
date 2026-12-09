import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CircleCheck, Printer, Route, XCircle } from "lucide-react";
import { ConfirmAction } from "@/components/common/confirm-action";
import { PageHeader } from "@/components/layout/page-header";
import {
  OrderLines,
  OrderOverview,
  PaymentHistory,
  Section,
  StatusHistory,
} from "@/components/orders/order-sections";
import { OrderTimeline } from "@/components/orders/order-timeline";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { changeOrderStatus } from "@/lib/actions/orders";
import { getOrderDetail } from "@/lib/data/orders";
import { buildTimeline } from "@/lib/order-timeline";

export const metadata: Metadata = { title: "Track order" };

export default async function CustomerOrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  // RLS returns the order only if it belongs to the signed-in customer.
  const detail = await getOrderDetail(id);
  if (!detail) notFound();
  const { order } = detail;
  const steps = buildTimeline(detail);

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-3 -ml-2">
        <Link href="/customer/orders">
          <ArrowLeft aria-hidden /> My orders
        </Link>
      </Button>
      <PageHeader
        title={`Order ${order.reference_no}`}
        description="Live status from the shop. Every step below was recorded by our staff."
        actions={
          <>
            {detail.payments.length > 0 && (
              <Button asChild variant="outline">
                <Link href={`/print/receipt/${order.id}`} target="_blank">
                  <Printer aria-hidden /> Receipt
                </Link>
              </Button>
            )}
            {order.status === "submitted" && (
              <ConfirmAction
                action={changeOrderStatus}
                hidden={{ orderId: order.id, newStatus: "cancelled" }}
                destructive
                title="Cancel this order?"
                description="You can cancel while the shop has not accepted the order yet. This cannot be undone."
                confirmLabel="Cancel order"
                reason={{
                  label: "Reason for cancelling",
                  required: true,
                  placeholder: "e.g. Changed my schedule",
                }}
                trigger={
                  <Button variant="outline" className="text-destructive">
                    <XCircle aria-hidden /> Cancel order
                  </Button>
                }
              />
            )}
          </>
        }
      />

      {sp.placed === "1" && (
        <Alert className="border-brand-sky/40 bg-brand-sky/10 mb-6">
          <CircleCheck className="text-brand-sky" />
          <AlertTitle>Order submitted</AlertTitle>
          <AlertDescription>
            <p>
              Your reference number is{" "}
              <strong className="font-mono">{order.reference_no}</strong>. We
              will notify you here as soon as the shop accepts your order. The
              final amount is based on the weight or item count our staff
              confirm.
            </p>
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="space-y-6">
          <Section title="Tracking" icon={Route}>
            <OrderTimeline steps={steps} />
          </Section>
          <StatusHistory detail={detail} />
        </div>
        <div className="space-y-6">
          <OrderOverview detail={detail} />
          <OrderLines detail={detail} />
          <PaymentHistory detail={detail} />
        </div>
      </div>
    </>
  );
}

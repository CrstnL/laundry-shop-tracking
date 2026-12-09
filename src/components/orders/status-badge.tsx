import { cn } from "@/lib/utils";
import {
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  isOrderStatus,
  isPaymentStatus,
  type OrderStatus,
  type PaymentStatus,
} from "@/types";

const ORDER_COLORS: Record<OrderStatus, string> = {
  submitted: "bg-amber-50 text-amber-800 ring-amber-200",
  accepted: "bg-sky-50 text-sky-800 ring-sky-200",
  received: "bg-sky-50 text-sky-800 ring-sky-200",
  inspected: "bg-indigo-50 text-indigo-800 ring-indigo-200",
  processing: "bg-blue-50 text-blue-800 ring-blue-200",
  quality_check: "bg-violet-50 text-violet-800 ring-violet-200",
  ready_for_pickup: "bg-teal-50 text-teal-800 ring-teal-200",
  out_for_delivery: "bg-cyan-50 text-cyan-800 ring-cyan-200",
  released: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  cancelled: "bg-rose-50 text-rose-800 ring-rose-200",
  on_hold: "bg-orange-50 text-orange-800 ring-orange-200",
};

const PAYMENT_COLORS: Record<PaymentStatus, string> = {
  unpaid: "bg-rose-50 text-rose-800 ring-rose-200",
  partially_paid: "bg-amber-50 text-amber-800 ring-amber-200",
  paid: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  refunded: "bg-slate-100 text-slate-700 ring-slate-200",
};

const pill = "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset";

/** Coloured pill for an order status. Text is always shown, so colour is never the only signal. */
export function OrderStatusBadge({ status, className }: { status: string | null; className?: string }) {
  if (!isOrderStatus(status)) return null;
  return (
    <span className={cn(pill, ORDER_COLORS[status], className)}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {ORDER_STATUS_LABELS[status]}
    </span>
  );
}

export function PaymentStatusBadge({ status, className }: { status: string | null; className?: string }) {
  if (!isPaymentStatus(status)) return null;
  return <span className={cn(pill, PAYMENT_COLORS[status], className)}>{PAYMENT_STATUS_LABELS[status]}</span>;
}

const VERIFY_COLORS: Record<string, string> = {
  pending: "bg-amber-50 text-amber-800 ring-amber-200",
  verified: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  rejected: "bg-rose-50 text-rose-800 ring-rose-200",
};

export function PaymentRecordBadge({ status }: { status: string }) {
  return (
    <span className={cn(pill, VERIFY_COLORS[status] ?? VERIFY_COLORS.pending, "capitalize")}>{status}</span>
  );
}

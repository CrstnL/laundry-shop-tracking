import {
  CalendarClock,
  ClipboardList,
  History,
  Receipt,
  Scale,
  Shirt,
} from "lucide-react";
import {
  OrderStatusBadge,
  PaymentRecordBadge,
  PaymentStatusBadge,
} from "@/components/orders/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { OrderDetail } from "@/lib/data/orders";
import { cn, formatDateTime, formatPeso, formatQuantity } from "@/lib/utils";
import {
  COLLECTION_METHOD_LABELS,
  FRAGRANCE_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PRICING_UNIT_LABELS,
  RELEASE_METHOD_LABELS,
  type CollectionMethod,
  type Fragrance,
  type OrderStatus,
  type PaymentMethod,
  type PricingUnit,
  type ReleaseMethod,
} from "@/types";

/*
 * Read-only sections of an order page. Every value comes from the database
 * rows loaded by getOrderDetail(); nothing here is computed on the client
 * except display formatting.
 */

export function Section({
  title,
  icon: Icon,
  children,
  actions,
  className,
}: {
  title: string;
  icon?: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
        <CardTitle className="flex items-center gap-2 text-base">
          {Icon && <Icon className="text-brand-sky size-4" />}
          {title}
        </CardTitle>
        {actions}
      </CardHeader>
      <CardContent className="min-w-0">{children}</CardContent>
    </Card>
  );
}

export function InfoRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,9rem)_1fr] gap-3 py-1.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 font-medium break-words">{children ?? "—"}</dd>
    </div>
  );
}

export function OrderOverview({
  detail,
  showCustomer = false,
}: {
  detail: OrderDetail;
  showCustomer?: boolean;
}) {
  const { order, customer, financials } = detail;
  const confirmedWeight = detail.intakes.reduce(
    (sum, i) => sum + Number(i.weight_kg ?? 0),
    0,
  );
  const items = detail.intakes.reduce(
    (sum, i) => sum + Number(i.item_count ?? 0),
    0,
  );
  return (
    <Section title="Order information" icon={ClipboardList}>
      <dl className="divide-y">
        <InfoRow label="Reference">
          <span className="font-mono">{order.reference_no}</span>
        </InfoRow>
        {showCustomer && customer && (
          <InfoRow label="Customer">
            {customer.full_name}
            <span className="text-muted-foreground block text-xs font-normal">
              {customer.email}
              {customer.phone ? ` · ${customer.phone}` : ""}
            </span>
          </InfoRow>
        )}
        <InfoRow label="Status">
          <OrderStatusBadge status={order.status} />
        </InfoRow>
        <InfoRow label="Payment">
          <PaymentStatusBadge status={financials?.payment_status ?? "unpaid"} />
        </InfoRow>
        <InfoRow label="Submitted">{formatDateTime(order.created_at)}</InfoRow>
        <InfoRow label="Last update">
          {formatDateTime(order.updated_at)}
        </InfoRow>
        <InfoRow label="Schedule">
          {order.preferred_schedule
            ? formatDateTime(order.preferred_schedule)
            : "Not set"}
        </InfoRow>
        <InfoRow label="Est. completion">
          {order.estimated_completion
            ? formatDateTime(order.estimated_completion)
            : "Set once the order is accepted"}
        </InfoRow>
        <InfoRow label="Collection">
          {COLLECTION_METHOD_LABELS[
            order.collection_method as CollectionMethod
          ] ?? order.collection_method}
        </InfoRow>
        <InfoRow label="Release">
          {RELEASE_METHOD_LABELS[order.release_method as ReleaseMethod] ??
            order.release_method}
        </InfoRow>
        {order.delivery_address && (
          <InfoRow label="Address">{order.delivery_address}</InfoRow>
        )}
        {order.recipient_name && (
          <InfoRow label="Recipient">
            {order.recipient_name}
            {order.recipient_phone ? ` · ${order.recipient_phone}` : ""}
          </InfoRow>
        )}
        <InfoRow label="Confirmed weight">
          {detail.intakes.length > 0 && confirmedWeight > 0
            ? `${confirmedWeight} kg`
            : "Not weighed yet"}
        </InfoRow>
        {items > 0 && <InfoRow label="Pieces counted">{items}</InfoRow>}
        {order.estimated_bags != null && (
          <InfoRow label="Bags (estimate)">{order.estimated_bags}</InfoRow>
        )}
        {order.fragrance_preference && (
          <InfoRow label="Fragrance">
            {FRAGRANCE_LABELS[order.fragrance_preference as Fragrance]}
          </InfoRow>
        )}
        {order.special_instructions && (
          <InfoRow label="Instructions">{order.special_instructions}</InfoRow>
        )}
        {order.handling_notes && (
          <InfoRow label="Handling notes">{order.handling_notes}</InfoRow>
        )}
        {order.hold_reason && order.status === "on_hold" && (
          <InfoRow label="On hold because">{order.hold_reason}</InfoRow>
        )}
        {order.cancel_reason && (
          <InfoRow label="Cancel reason">{order.cancel_reason}</InfoRow>
        )}
        {order.released_at && (
          <InfoRow label="Released">
            {formatDateTime(order.released_at)}
          </InfoRow>
        )}
      </dl>
    </Section>
  );
}

export function OrderLines({
  detail,
  actions,
}: {
  detail: OrderDetail;
  actions?: React.ReactNode;
}) {
  const { lines, financials } = detail;
  return (
    <Section title="Services and charges" icon={Shirt} actions={actions}>
      <ul className="divide-y">
        {lines.map((l) => {
          const unit = l.pricing_unit as PricingUnit;
          const qty = l.confirmed_quantity ?? l.estimated_quantity;
          return (
            <li
              key={l.id}
              className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm"
            >
              <div className="min-w-0">
                <p className="font-medium">{l.service?.name ?? "Service"}</p>
                <p className="text-muted-foreground text-xs">
                  {l.applied_rate != null
                    ? `${formatPeso(l.applied_rate)} ${PRICING_UNIT_LABELS[unit]}`
                    : "Price by quotation"}
                  {Number(l.applied_minimum_charge) > 0 &&
                    ` · min. ${formatPeso(l.applied_minimum_charge)}`}
                </p>
                {unit !== "flat" && (
                  <p className="text-muted-foreground text-xs">
                    {l.confirmed_quantity != null
                      ? `Confirmed: ${formatQuantity(Number(l.confirmed_quantity), unit)}`
                      : qty != null
                        ? `Estimate: ${formatQuantity(Number(qty), unit)} (awaiting confirmation by the shop)`
                        : "Quantity to be confirmed by the shop"}
                  </p>
                )}
                {l.notes && (
                  <p className="text-muted-foreground mt-1 text-xs italic">
                    “{l.notes}”
                  </p>
                )}
              </div>
              <p className="font-semibold tabular-nums">
                {l.line_total != null ? (
                  formatPeso(l.line_total)
                ) : (
                  <span className="text-muted-foreground font-normal">
                    Pending
                  </span>
                )}
              </p>
            </li>
          );
        })}
      </ul>
      {financials && (
        <dl className="mt-2 space-y-1 border-t pt-3 text-sm">
          <Money label="Subtotal" value={financials.subtotal} />
          {Number(financials.delivery_fee) > 0 && (
            <Money
              label="Pickup / delivery fee"
              value={financials.delivery_fee}
            />
          )}
          {Number(financials.discount_amount) > 0 && (
            <Money
              label="Discount"
              value={-Number(financials.discount_amount)}
            />
          )}
          <Money label="Total" value={financials.total_due} strong />
          <Money label="Paid (verified)" value={financials.net_paid} />
          {Number(financials.amount_pending_verification) > 0 && (
            <Money
              label="Awaiting verification"
              value={financials.amount_pending_verification}
              muted
            />
          )}
          <Money label="Balance" value={financials.balance} strong />
          {financials.has_unpriced_items && (
            <p className="text-muted-foreground pt-1 text-xs">
              Some items are still being weighed, counted or quoted. The total
              updates once the shop confirms them.
            </p>
          )}
        </dl>
      )}
    </Section>
  );
}

function Money({
  label,
  value,
  strong,
  muted,
}: {
  label: string;
  value: number | string | null;
  strong?: boolean;
  muted?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex justify-between gap-3",
        strong && "text-base font-semibold",
        muted && "text-muted-foreground",
      )}
    >
      <dt>{label}</dt>
      <dd className="tabular-nums">{formatPeso(value)}</dd>
    </div>
  );
}

export function PaymentHistory({
  detail,
  actions,
  rowActions,
}: {
  detail: OrderDetail;
  actions?: React.ReactNode;
  rowActions?: (p: OrderDetail["payments"][number]) => React.ReactNode;
}) {
  return (
    <Section title="Payments" icon={Receipt} actions={actions}>
      {detail.payments.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          No payments recorded yet. Payments are recorded by the shop at the
          counter.
        </p>
      ) : (
        <ul className="divide-y">
          {detail.payments.map((p) => (
            <li
              key={p.id}
              className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm"
            >
              <div className="min-w-0">
                <p className="font-medium">
                  {p.payment_type === "refund" ? "Refund" : "Payment"} ·{" "}
                  {PAYMENT_METHOD_LABELS[p.method as PaymentMethod]}
                  {p.reference_no && (
                    <span className="text-muted-foreground font-mono text-xs">
                      {" "}
                      #{p.reference_no}
                    </span>
                  )}
                </p>
                <p className="text-muted-foreground text-xs">
                  {formatDateTime(p.paid_at)}
                </p>
                {p.notes && (
                  <p className="text-muted-foreground text-xs">{p.notes}</p>
                )}
                {rowActions && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {rowActions(p)}
                  </div>
                )}
              </div>
              <div className="flex flex-col items-end gap-1">
                <span
                  className={cn(
                    "font-semibold tabular-nums",
                    p.payment_type === "refund" && "text-destructive",
                  )}
                >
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
  );
}

export function StatusHistory({ detail }: { detail: OrderDetail }) {
  return (
    <Section title="Status history" icon={History}>
      <ul className="space-y-3">
        {[...detail.logs].reverse().map((l) => (
          <li key={l.id} className="text-sm">
            <p className="font-medium">
              {l.from_status
                ? `${ORDER_STATUS_LABELS[l.from_status as OrderStatus]} → `
                : ""}
              {ORDER_STATUS_LABELS[l.to_status as OrderStatus]}
            </p>
            <p className="text-muted-foreground text-xs">
              {formatDateTime(l.created_at)}
              {l.actor?.full_name ? ` · ${l.actor.full_name}` : ""}
            </p>
            {l.remarks && (
              <p className="text-muted-foreground text-xs">{l.remarks}</p>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function IntakeSummary({
  detail,
  children,
}: {
  detail: OrderDetail;
  children?: React.ReactNode;
}) {
  return (
    <Section title="Reception and inspection" icon={Scale}>
      {detail.intakes.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          The laundry has not been received at the shop yet.
        </p>
      ) : (
        <ul className="divide-y">
          {detail.intakes.map((i) => (
            <li key={i.id} className="py-3 text-sm">
              <p className="font-medium">
                {i.bag_label ? `Bag ${i.bag_label}` : "Bag"} ·{" "}
                {i.weight_kg != null ? `${i.weight_kg} kg` : "not weighed"}
                {i.item_count != null ? ` · ${i.item_count} pcs` : ""}
              </p>
              <p className="text-muted-foreground text-xs">
                Received {formatDateTime(i.received_at)}
              </p>
              {i.inspection_notes && (
                <p className="text-xs">Inspection: {i.inspection_notes}</p>
              )}
              {i.damage_notes && (
                <p className="text-destructive text-xs">
                  Stains / damage: {i.damage_notes}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      {children}
    </Section>
  );
}

export function ScheduleNote({ detail }: { detail: OrderDetail }) {
  if (!detail.order.estimated_completion) return null;
  return (
    <p className="text-muted-foreground flex items-center gap-2 text-sm">
      <CalendarClock className="size-4" /> Estimated completion{" "}
      {formatDateTime(detail.order.estimated_completion)}
    </p>
  );
}

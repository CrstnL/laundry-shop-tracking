import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/common/print-button";
import { getOrderDetail } from "@/lib/data/orders";
import { getShopSettings } from "@/lib/data/settings";
import { formatDateTime, formatPeso, formatQuantity } from "@/lib/utils";
import { PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS, type PaymentMethod, type PaymentStatus, type PricingUnit } from "@/types";

export const metadata: Metadata = { title: "Receipt" };

/**
 * Printable statement of charges and payments. It lists only VERIFIED
 * payments as paid, so it never shows money the shop has not confirmed.
 */
export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [detail, shop] = await Promise.all([getOrderDetail(id), getShopSettings()]);
  if (!detail) notFound();
  const { order, customer, lines, financials } = detail;
  const payments = detail.payments.filter((p) => p.status === "verified");

  return (
    <article className="space-y-6 text-sm">
      <div className="flex justify-end print:hidden">
        <PrintButton label="Print receipt" />
      </div>
      <header className="border-b pb-4 text-center">
        <h1 className="text-xl font-bold">{shop.shop_name}</h1>
        {shop.address && <p>{shop.address}</p>}
        <p>
          {[shop.contact_phone, shop.contact_email].filter(Boolean).join(" · ")}
        </p>
        {shop.contact_is_sample && <p className="text-xs italic">(Sample contact details)</p>}
        <p className="mt-3 text-lg font-semibold">Order Receipt</p>
        <p className="text-xs">This is a statement of charges and payments, not an official BIR receipt.</p>
      </header>

      <section className="grid grid-cols-2 gap-2">
        <p>
          <span className="block text-xs text-gray-500">Reference</span>
          <span className="font-mono font-semibold">{order.reference_no}</span>
        </p>
        <p>
          <span className="block text-xs text-gray-500">Customer</span>
          {customer?.full_name}
        </p>
        <p>
          <span className="block text-xs text-gray-500">Order date</span>
          {formatDateTime(order.created_at)}
        </p>
        <p>
          <span className="block text-xs text-gray-500">Printed</span>
          {formatDateTime(new Date())}
        </p>
      </section>

      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b text-left">
            <th className="py-1">Service</th>
            <th className="py-1">Qty</th>
            <th className="py-1 text-right">Rate</th>
            <th className="py-1 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.id} className="border-b border-dashed">
              <td className="py-1">{l.service?.name}</td>
              <td className="py-1">
                {l.confirmed_quantity != null ? formatQuantity(Number(l.confirmed_quantity), l.pricing_unit as PricingUnit) : "—"}
              </td>
              <td className="py-1 text-right">{l.applied_rate != null ? formatPeso(l.applied_rate) : "Quote"}</td>
              <td className="py-1 text-right">{l.line_total != null ? formatPeso(l.line_total) : "Pending"}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {financials && (
        <dl className="ml-auto w-64 space-y-1">
          <Row label="Subtotal" value={formatPeso(financials.subtotal)} />
          {Number(financials.delivery_fee) > 0 && <Row label="Pickup/delivery fee" value={formatPeso(financials.delivery_fee)} />}
          {Number(financials.discount_amount) > 0 && <Row label="Discount" value={`−${formatPeso(financials.discount_amount)}`} />}
          <Row label="Total" value={formatPeso(financials.total_due)} bold />
          <Row label="Paid" value={formatPeso(financials.net_paid)} />
          <Row label="Balance" value={formatPeso(financials.balance)} bold />
          <Row label="Status" value={PAYMENT_STATUS_LABELS[financials.payment_status as PaymentStatus]} />
        </dl>
      )}

      <section>
        <h2 className="mb-1 font-semibold">Verified payments</h2>
        {payments.length === 0 ? (
          <p>No verified payments yet.</p>
        ) : (
          <ul className="space-y-1">
            {payments.map((p) => (
              <li key={p.id} className="flex justify-between gap-3">
                <span>
                  {formatDateTime(p.paid_at)} · {p.payment_type === "refund" ? "Refund" : "Payment"} ·{" "}
                  {PAYMENT_METHOD_LABELS[p.method as PaymentMethod]}
                  {p.reference_no ? ` #${p.reference_no}` : ""}
                </span>
                <span>
                  {p.payment_type === "refund" ? "−" : ""}
                  {formatPeso(p.amount)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="border-t pt-3 text-center text-xs">Thank you for trusting {shop.shop_name}.</p>
    </article>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between ${bold ? "font-semibold" : ""}`}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

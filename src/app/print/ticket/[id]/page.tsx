import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/common/print-button";
import { requireRole } from "@/lib/auth";
import { getOrderDetail } from "@/lib/data/orders";
import { getShopSettings } from "@/lib/data/settings";
import { formatDateTime, formatQuantity } from "@/lib/utils";
import { FRAGRANCE_LABELS, RELEASE_METHOD_LABELS, type Fragrance, type PricingUnit, type ReleaseMethod } from "@/types";

export const metadata: Metadata = { title: "Order ticket and bag labels" };

/** Claim ticket for the customer plus one cut-out label per received bag. Staff and admin only. */
export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(["staff", "admin"]);
  const { id } = await params;
  const [detail, shop] = await Promise.all([getOrderDetail(id), getShopSettings()]);
  if (!detail) notFound();
  const { order, customer, lines, intakes } = detail;

  return (
    <div className="space-y-8 text-sm">
      <div className="flex justify-end print:hidden">
        <PrintButton label="Print ticket and labels" />
      </div>

      <section className="rounded border-2 border-dashed border-gray-400 p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-bold">{shop.shop_name}</p>
            <p className="text-xs">Claim ticket — present this when collecting your laundry.</p>
          </div>
          <p className="font-mono text-2xl font-bold">{order.reference_no}</p>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-2">
          <Item label="Customer" value={customer?.full_name} />
          <Item label="Phone" value={customer?.phone} />
          <Item label="Received" value={intakes[0] ? formatDateTime(intakes[0].received_at) : "Not yet received"} />
          <Item label="Est. completion" value={order.estimated_completion ? formatDateTime(order.estimated_completion) : "—"} />
          <Item label="Release" value={RELEASE_METHOD_LABELS[order.release_method as ReleaseMethod]} />
          <Item label="Bags" value={String(intakes.length || order.estimated_bags || "—")} />
          {order.fragrance_preference && (
            <Item label="Fragrance" value={FRAGRANCE_LABELS[order.fragrance_preference as Fragrance]} />
          )}
        </dl>
        <ul className="mt-4 list-disc pl-5">
          {lines.map((l) => (
            <li key={l.id}>
              {l.service?.name}
              {l.confirmed_quantity != null && ` — ${formatQuantity(Number(l.confirmed_quantity), l.pricing_unit as PricingUnit)}`}
            </li>
          ))}
        </ul>
        {order.special_instructions && <p className="mt-3">Instructions: {order.special_instructions}</p>}
      </section>

      <section>
        <h2 className="mb-3 font-semibold print:hidden">Bag labels</h2>
        {intakes.length === 0 ? (
          <p className="print:hidden">Record the reception of the laundry first to print bag labels.</p>
        ) : (
          <div className="grid grid-cols-2 gap-4">
            {intakes.map((i, n) => (
              <div key={i.id} className="break-inside-avoid rounded border-2 border-black p-3">
                <p className="font-mono text-xl font-bold">{order.reference_no}</p>
                <p className="font-semibold">{customer?.full_name}</p>
                <p>
                  Bag {i.bag_label || n + 1} of {intakes.length}
                  {i.weight_kg != null ? ` · ${i.weight_kg} kg` : ""}
                  {i.item_count != null ? ` · ${i.item_count} pcs` : ""}
                </p>
                {i.damage_notes && <p className="text-xs">Damage: {i.damage_notes}</p>}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Item({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <dt className="text-xs text-gray-500">{label}</dt>
      <dd className="font-medium">{value || "—"}</dd>
    </div>
  );
}

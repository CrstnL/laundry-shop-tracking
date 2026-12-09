import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { OrderStatusBadge, PaymentStatusBadge } from "@/components/orders/status-badge";
import { Button } from "@/components/ui/button";
import type { OrderListRow } from "@/lib/data/orders";
import { formatDate, formatPeso } from "@/lib/utils";

/**
 * Responsive order list: a table on tablets/desktops, stacked cards on phones.
 */
export function OrdersTable({
  rows,
  hrefFor,
  showCustomer = false,
}: {
  rows: OrderListRow[];
  hrefFor: (id: string) => string;
  showCustomer?: boolean;
}) {
  return (
    <>
      <div className="relative hidden overflow-x-auto rounded-2xl bg-white shadow-sm md:block">
        <table className="w-full text-sm">
          <thead className="border-b bg-brand-ice/40 text-left text-xs tracking-wide text-muted-foreground uppercase">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Reference</th>
              <th scope="col" className="px-4 py-3 font-semibold">Date</th>
              {showCustomer && <th scope="col" className="px-4 py-3 font-semibold">Customer</th>}
              <th scope="col" className="px-4 py-3 font-semibold">Services</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">Amount</th>
              <th scope="col" className="px-4 py-3 font-semibold">Status</th>
              <th scope="col" className="px-4 py-3 font-semibold">Payment</th>
              <th scope="col" className="px-4 py-3"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-brand-ice/30">
                <td className="px-4 py-3 font-semibold whitespace-nowrap text-brand-navy">{r.reference_no}</td>
                <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">{formatDate(r.created_at)}</td>
                {showCustomer && <td className="px-4 py-3">{r.customer_name ?? "—"}</td>}
                <td className="max-w-56 truncate px-4 py-3" title={r.services.join(", ")}>
                  {r.services.join(", ") || "—"}
                </td>
                <td className="px-4 py-3 text-right font-medium whitespace-nowrap">
                  {formatPeso(r.total_due)}
                  {r.has_unpriced_items && <span className="block text-xs text-muted-foreground">+ quote pending</span>}
                </td>
                <td className="px-4 py-3"><OrderStatusBadge status={r.status} /></td>
                <td className="px-4 py-3"><PaymentStatusBadge status={r.payment_status} /></td>
                <td className="px-4 py-3 text-right">
                  <Button asChild size="sm" variant="outline">
                    <Link href={hrefFor(r.id)}>
                      View details<span className="sr-only"> for {r.reference_no}</span>
                    </Link>
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="space-y-3 md:hidden">
        {rows.map((r) => (
          <li key={r.id}>
            <Link href={hrefFor(r.id)} className="block rounded-2xl bg-white p-4 shadow-sm active:bg-brand-ice/40">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-brand-navy">{r.reference_no}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDate(r.created_at)}
                    {showCustomer && r.customer_name ? ` · ${r.customer_name}` : ""}
                  </p>
                </div>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </div>
              <p className="mt-2 truncate text-sm">{r.services.join(", ")}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <OrderStatusBadge status={r.status} />
                <PaymentStatusBadge status={r.payment_status} />
                <span className="ml-auto font-semibold">{formatPeso(r.total_due)}</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

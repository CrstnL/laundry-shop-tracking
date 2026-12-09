import type { Metadata } from "next";
import Link from "next/link";
import { Wallet } from "lucide-react";
import { ConfirmAction } from "@/components/common/confirm-action";
import { EmptyState } from "@/components/common/empty-state";
import { InlineAction } from "@/components/common/inline-action";
import { Pagination } from "@/components/common/pagination";
import { PageHeader } from "@/components/layout/page-header";
import { PaymentRecordBadge } from "@/components/orders/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { setPaymentVerification } from "@/lib/actions/payments";
import { createClient } from "@/lib/supabase/server";
import { cn, formatDateTime, formatPeso, manilaDayBoundary } from "@/lib/utils";
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS, type PaymentMethod } from "@/types";

export const metadata: Metadata = { title: "Payments" };
const PAGE_SIZE = 20;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export default async function AdminPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const status = ["pending", "verified", "rejected"].includes(sp.status ?? "") ? sp.status : undefined;
  const method = (PAYMENT_METHODS as readonly string[]).includes(sp.method ?? "") ? sp.method : undefined;
  const type = ["payment", "refund"].includes(sp.type ?? "") ? sp.type : undefined;
  const from = sp.from && DATE.test(sp.from) ? sp.from : undefined;
  const to = sp.to && DATE.test(sp.to) ? sp.to : undefined;
  const q = sp.q?.trim().slice(0, 60).replace(/[%_,()]/g, "");
  const page = Math.max(1, Number(sp.page) || 1);
  const supabase = await createClient();

  let query = supabase
    .from("payments")
    .select("*, order:orders!inner(id, reference_no, customer:profiles!orders_customer_id_fkey(full_name))", { count: "exact" })
    .order("paid_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status) query = query.eq("status", status);
  if (method) query = query.eq("method", method);
  if (type) query = query.eq("payment_type", type);
  if (from) query = query.gte("paid_at", manilaDayBoundary(from));
  if (to) query = query.lt("paid_at", manilaDayBoundary(to, true));
  if (q) {
    // Match either the transaction reference or the order reference.
    const { data: hits } = await supabase.from("orders").select("id").ilike("reference_no", `%${q}%`).limit(200);
    const ids = (hits ?? []).map((h) => h.id);
    query = query.or(ids.length ? `reference_no.ilike.%${q}%,order_id.in.(${ids.join(",")})` : `reference_no.ilike.%${q}%`);
  }
  const { data, count, error } = await query;
  const params = { status, method, type, from, to, q };

  return (
    <>
      <PageHeader
        title="Payments"
        description="Every payment and refund. Only verified payments count as collected revenue."
      />
      <form method="get" className="mb-5 grid gap-3 rounded-2xl bg-white p-4 shadow-sm sm:grid-cols-3 lg:grid-cols-6" role="search">
        <input name="q" defaultValue={q} placeholder="Order or transaction ref." aria-label="Search reference" className="border-input h-10 rounded-md border px-3 text-sm lg:col-span-2" />
        <select name="status" defaultValue={status ?? ""} aria-label="Verification" className="border-input h-10 rounded-md border bg-white px-2 text-sm">
          <option value="">Any status</option>
          <option value="pending">To verify</option>
          <option value="verified">Verified</option>
          <option value="rejected">Rejected</option>
        </select>
        <select name="method" defaultValue={method ?? ""} aria-label="Method" className="border-input h-10 rounded-md border bg-white px-2 text-sm">
          <option value="">Any method</option>
          {PAYMENT_METHODS.map((m) => (
            <option key={m} value={m}>
              {PAYMENT_METHOD_LABELS[m]}
            </option>
          ))}
        </select>
        <select name="type" defaultValue={type ?? ""} aria-label="Type" className="border-input h-10 rounded-md border bg-white px-2 text-sm">
          <option value="">Payments and refunds</option>
          <option value="payment">Payments</option>
          <option value="refund">Refunds</option>
        </select>
        <div className="flex gap-2">
          <Button type="submit" className="flex-1">
            Filter
          </Button>
          {Object.values(params).some(Boolean) && (
            <Button asChild variant="ghost">
              <Link href="/admin/payments">Clear</Link>
            </Button>
          )}
        </div>
        <label className="text-muted-foreground flex items-center gap-2 text-xs sm:col-span-1 lg:col-span-2">
          From
          <input type="date" name="from" defaultValue={from} className="border-input h-10 flex-1 rounded-md border px-2 text-sm" />
        </label>
        <label className="text-muted-foreground flex items-center gap-2 text-xs lg:col-span-2">
          To
          <input type="date" name="to" defaultValue={to} className="border-input h-10 flex-1 rounded-md border px-2 text-sm" />
        </label>
      </form>

      {error ? (
        <EmptyState title="Could not load payments" description="Please refresh the page." />
      ) : !data?.length ? (
        <EmptyState icon={Wallet} title="No payments found" description="Payments appear here once recorded on an order." />
      ) : (
        <Card className="divide-y p-0">
          {data.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center gap-3 p-4 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  <Link href={`/admin/orders/${p.order.id}`} className="font-mono hover:underline">
                    {p.order.reference_no}
                  </Link>{" "}
                  · {p.order.customer?.full_name}
                </p>
                <p className="text-muted-foreground text-xs">
                  {p.payment_type === "refund" ? "Refund · " : ""}
                  {PAYMENT_METHOD_LABELS[p.method as PaymentMethod]}
                  {p.reference_no ? ` #${p.reference_no}` : ""} · {formatDateTime(p.paid_at)}
                </p>
                {p.notes && <p className="text-muted-foreground text-xs">{p.notes}</p>}
              </div>
              <span className={cn("font-semibold tabular-nums", p.payment_type === "refund" && "text-destructive")}>
                {p.payment_type === "refund" ? "−" : ""}
                {formatPeso(p.amount)}
              </span>
              <PaymentRecordBadge status={p.status} />
              {p.status === "pending" && (
                <div className="flex gap-2">
                  <InlineAction action={setPaymentVerification} hidden={{ paymentId: p.id, decision: "verified" }} variant="default">
                    Verify
                  </InlineAction>
                  <ConfirmAction
                    action={setPaymentVerification}
                    hidden={{ paymentId: p.id, decision: "rejected" }}
                    destructive
                    title="Reject this payment?"
                    description="Use this when the transfer cannot be found in the shop's account."
                    confirmLabel="Reject"
                    reason={{ label: "Reason", required: true }}
                    trigger={
                      <Button size="sm" variant="outline" className="text-destructive">
                        Reject
                      </Button>
                    }
                  />
                </div>
              )}
            </div>
          ))}
        </Card>
      )}
      <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/admin/payments" params={params} />
    </>
  );
}

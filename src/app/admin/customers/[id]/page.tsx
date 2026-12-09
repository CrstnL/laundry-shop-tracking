import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, PlusCircle } from "lucide-react";
import { EditProfileButton } from "@/components/admin/forms";
import { ConfirmAction } from "@/components/common/confirm-action";
import { Pagination } from "@/components/common/pagination";
import { PageHeader } from "@/components/layout/page-header";
import { InfoRow, Section } from "@/components/orders/order-sections";
import { OrdersTable } from "@/components/orders/orders-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { setUserActive } from "@/lib/actions/users";
import { listOrders, PAGE_SIZE } from "@/lib/data/orders";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatPeso } from "@/lib/utils";

export const metadata: Metadata = { title: "Customer" };

export default async function AdminCustomerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const page = Math.max(1, Number(sp.page) || 1);
  const supabase = await createClient();
  const { data: c } = await supabase
    .from("profiles")
    .select("id, full_name, email, phone, address, is_active, created_at, role")
    .eq("id", id)
    .eq("role", "customer")
    .maybeSingle();
  if (!c) notFound();
  const [{ rows, total }, { data: money }] = await Promise.all([
    listOrders({ page, customerId: id }),
    supabase.from("order_financials").select("total_due, net_paid, balance, order_status").eq("customer_id", id),
  ]);
  const open = (money ?? []).filter((m) => m.order_status !== "cancelled");
  const spent = open.reduce((s, m) => s + Number(m.net_paid ?? 0), 0);
  const owed = open.reduce((s, m) => s + Number(m.balance ?? 0), 0);

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-3 -ml-2">
        <Link href="/admin/customers">
          <ArrowLeft aria-hidden /> Customers
        </Link>
      </Button>
      <PageHeader
        title={c.full_name}
        description={`Customer since ${formatDate(c.created_at)}`}
        actions={
          <>
            <Button asChild>
              <Link href="/admin/orders/new">
                <PlusCircle aria-hidden /> Walk-in order
              </Link>
            </Button>
            <EditProfileButton user={c} />
            <ConfirmAction
              action={setUserActive}
              hidden={{ userId: c.id, active: String(!c.is_active) }}
              destructive={c.is_active}
              title={c.is_active ? "Deactivate this account?" : "Reactivate this account?"}
              description={
                c.is_active
                  ? "The customer can no longer sign in or place orders. Their order history is kept."
                  : "The customer can sign in and order again."
              }
              confirmLabel={c.is_active ? "Deactivate" : "Reactivate"}
              trigger={<Button variant="outline">{c.is_active ? "Deactivate" : "Reactivate"}</Button>}
            />
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Section title="Profile">
          <dl className="divide-y">
            <InfoRow label="Status">{c.is_active ? <Badge>Active</Badge> : <Badge variant="outline">Deactivated</Badge>}</InfoRow>
            <InfoRow label="Email">{c.email}</InfoRow>
            <InfoRow label="Mobile">{c.phone ?? "—"}</InfoRow>
            <InfoRow label="Address">{c.address ?? "—"}</InfoRow>
            <InfoRow label="Orders">{total}</InfoRow>
            <InfoRow label="Paid (verified)">{formatPeso(spent)}</InfoRow>
            <InfoRow label="Balance due">{formatPeso(owed)}</InfoRow>
          </dl>
        </Section>
        <Section title="Order history">
          {rows.length ? (
            <>
              <OrdersTable rows={rows} hrefFor={(oid) => `/admin/orders/${oid}`} />
              <Pagination page={page} pageSize={PAGE_SIZE} total={total} basePath={`/admin/customers/${id}`} params={{}} />
            </>
          ) : (
            <p className="text-muted-foreground text-sm">No orders yet.</p>
          )}
        </Section>
      </div>
    </>
  );
}

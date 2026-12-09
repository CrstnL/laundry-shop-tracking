import type { Metadata } from "next";
import Link from "next/link";
import { Users } from "lucide-react";
import { NewAccountButton } from "@/components/admin/forms";
import { EmptyState } from "@/components/common/empty-state";
import { Pagination } from "@/components/common/pagination";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Customers" };
const PAGE_SIZE = 15;

/** Customer accounts. Only profile columns are read; passwords live in Supabase Auth and are never visible. */
export default async function AdminCustomersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const q = sp.q?.trim().slice(0, 80).replace(/[%_,()]/g, "");
  const show = ["active", "inactive"].includes(sp.show ?? "") ? sp.show! : "all";
  const page = Math.max(1, Number(sp.page) || 1);
  const supabase = await createClient();

  let query = supabase
    .from("profiles")
    .select("id, full_name, email, phone, is_active, created_at, orders:orders!orders_customer_id_fkey(count)", { count: "exact" })
    .eq("role", "customer")
    .order("full_name")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) query = query.or(`full_name.ilike.%${q}%,email.ilike.%${q}%,phone.ilike.%${q}%`);
  if (show !== "all") query = query.eq("is_active", show === "active");
  const { data, count, error } = await query;

  return (
    <>
      <PageHeader
        title="Customers"
        description="Search by name, email or mobile number."
        actions={<NewAccountButton role="customer" label="Add customer" />}
      />
      <form method="get" className="mb-5 flex flex-wrap gap-2 rounded-2xl bg-white p-4 shadow-sm" role="search">
        <input
          name="q"
          defaultValue={q}
          placeholder="Name, email or mobile"
          aria-label="Search customers"
          className="border-input h-10 min-w-0 flex-1 rounded-md border px-3 text-sm"
        />
        <select name="show" defaultValue={show} aria-label="Account status" className="border-input h-10 rounded-md border bg-white px-2 text-sm">
          <option value="all">All accounts</option>
          <option value="active">Active</option>
          <option value="inactive">Deactivated</option>
        </select>
        <Button type="submit">Search</Button>
        {(q || show !== "all") && (
          <Button asChild variant="ghost">
            <Link href="/admin/customers">Clear</Link>
          </Button>
        )}
      </form>
      {error ? (
        <EmptyState title="Could not load customers" description="Please refresh the page." />
      ) : !data?.length ? (
        <EmptyState icon={Users} title="No customers found" description="Try another search or add a customer." />
      ) : (
        <Card className="divide-y p-0">
          {data.map((c) => (
            <Link key={c.id} href={`/admin/customers/${c.id}`} className="hover:bg-brand-ice/30 flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  {c.full_name}
                  {!c.is_active && <Badge variant="outline">Deactivated</Badge>}
                </p>
                <p className="text-muted-foreground truncate text-sm">
                  {c.email}
                  {c.phone ? ` · ${c.phone}` : ""}
                </p>
              </div>
              <div className="text-muted-foreground text-right text-xs">
                <p className="text-brand-navy text-sm font-semibold">{c.orders?.[0]?.count ?? 0} orders</p>
                Joined {formatDate(c.created_at)}
              </div>
            </Link>
          ))}
        </Card>
      )}
      <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/admin/customers" params={{ q, show: show === "all" ? undefined : show }} />
    </>
  );
}

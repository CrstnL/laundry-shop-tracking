import type { Metadata } from "next";
import Link from "next/link";
import { Package, PlusCircle } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { Pagination } from "@/components/common/pagination";
import { PageHeader } from "@/components/layout/page-header";
import { OrderFiltersBar } from "@/components/orders/order-filters";
import { OrdersTable } from "@/components/orders/orders-table";
import { Button } from "@/components/ui/button";
import { filterParams, listOrders, PAGE_SIZE, readFilters } from "@/lib/data/orders";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Orders" };

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filters = readFilters(await searchParams);
  const supabase = await createClient();
  const [{ rows, total }, { data: services }, { data: staff }] = await Promise.all([
    listOrders(filters),
    supabase.from("services").select("id, name").order("name"),
    supabase.from("profiles").select("id, full_name").eq("role", "staff").order("full_name"),
  ]);
  const params = filterParams(filters);

  return (
    <>
      <PageHeader
        title="Orders"
        description={`${total} order(s) match. Search by reference or customer; filter by status, payment, service, staff or date.`}
        actions={
          <Button asChild>
            <Link href="/admin/orders/new">
              <PlusCircle aria-hidden /> Walk-in order
            </Link>
          </Button>
        }
      />
      <OrderFiltersBar basePath="/admin/orders" filters={filters} services={services ?? []} staff={staff ?? []} showCustomer />
      {rows.length ? (
        <>
          <OrdersTable rows={rows} hrefFor={(id) => `/admin/orders/${id}`} showCustomer />
          <Pagination page={filters.page} pageSize={PAGE_SIZE} total={total} basePath="/admin/orders" params={params} />
        </>
      ) : (
        <EmptyState icon={Package} title="No orders match your filters" description="Clear the filters or create a walk-in order." />
      )}
    </>
  );
}

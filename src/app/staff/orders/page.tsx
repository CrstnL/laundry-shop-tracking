import type { Metadata } from "next";
import { ClipboardList } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { Pagination } from "@/components/common/pagination";
import { PageHeader } from "@/components/layout/page-header";
import { OrderFiltersBar } from "@/components/orders/order-filters";
import { OrdersTable } from "@/components/orders/orders-table";
import { filterParams, listOrders, PAGE_SIZE, readFilters } from "@/lib/data/orders";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Assigned orders" };

/** Only orders assigned to the signed-in staff member are returned (RLS). */
export default async function StaffOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const filters = readFilters({ status: "active", ...sp });
  const supabase = await createClient();
  const [{ rows, total }, { data: services }] = await Promise.all([
    listOrders(filters),
    supabase.from("services").select("id, name").order("name"),
  ]);
  const params = filterParams(filters);
  return (
    <>
      <PageHeader title="Assigned orders" description="Orders assigned to you. Search by reference or customer and filter by status or date." />
      <OrderFiltersBar basePath="/staff/orders" filters={filters} services={services ?? []} showCustomer />
      {rows.length ? (
        <>
          <OrdersTable rows={rows} hrefFor={(id) => `/staff/orders/${id}`} showCustomer />
          <Pagination page={filters.page} pageSize={PAGE_SIZE} total={total} basePath="/staff/orders" params={params} />
        </>
      ) : (
        <EmptyState icon={ClipboardList} title="No assigned orders match" description="Change the filters, or check again when an admin assigns you work." />
      )}
    </>
  );
}

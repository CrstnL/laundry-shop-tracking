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

export const metadata: Metadata = { title: "My orders" };

export default async function CustomerOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filters = readFilters(await searchParams);
  const supabase = await createClient();
  const [{ rows, total }, { data: services }] = await Promise.all([
    listOrders(filters),
    supabase.from("services").select("id, name").order("name"),
  ]);
  const params = filterParams(filters);

  return (
    <>
      <PageHeader
        title="My orders"
        description="Your order history. Search by reference or filter by status, payment or date."
        actions={
          <Button asChild>
            <Link href="/customer/orders/new">
              <PlusCircle aria-hidden /> New order
            </Link>
          </Button>
        }
      />
      <OrderFiltersBar basePath="/customer/orders" filters={filters} services={services ?? []} />
      {rows.length ? (
        <>
          <OrdersTable rows={rows} hrefFor={(id) => `/customer/orders/${id}`} />
          <Pagination page={filters.page} pageSize={PAGE_SIZE} total={total} basePath="/customer/orders" params={params} />
        </>
      ) : (
        <EmptyState
          icon={Package}
          title={total === 0 && Object.values(params).every((v) => !v) ? "No orders yet" : "No orders match your filters"}
          description="Try another search, or place a new order."
        />
      )}
    </>
  );
}

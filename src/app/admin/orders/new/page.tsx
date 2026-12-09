import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { OrderWizard } from "@/components/orders/order-wizard";
import { Button } from "@/components/ui/button";
import { getShopSettings } from "@/lib/data/settings";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "New walk-in order" };

/** Admin encodes an order for a customer at the counter. The same place_order() RPC is used. */
export default async function NewWalkInOrderPage() {
  const supabase = await createClient();
  const [{ data: services }, { data: customers }, settings] = await Promise.all([
    supabase.from("services").select("*").eq("is_active", true).order("name"),
    supabase
      .from("profiles")
      .select("id, full_name, email, phone, address")
      .eq("role", "customer")
      .eq("is_active", true)
      .order("full_name"),
    getShopSettings(),
  ]);

  return (
    <>
      <PageHeader
        title="New walk-in order"
        description="Encode an order for a customer at the counter. The customer can then track it from their own account."
      />
      {!customers?.length ? (
        <EmptyState title="No customer accounts yet" description="Create the customer's account first.">
          <Button asChild>
            <Link href="/admin/customers?new=1">Add customer</Link>
          </Button>
        </EmptyState>
      ) : (
        <OrderWizard
          services={services ?? []}
          customers={customers}
          settings={{
            pickup_enabled: settings.pickup_enabled,
            delivery_enabled: settings.delivery_enabled,
            delivery_fee: Number(settings.delivery_fee),
            booking_days_ahead: settings.booking_days_ahead,
          }}
          defaultAddress=""
        />
      )}
    </>
  );
}

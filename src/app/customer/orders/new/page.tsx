import type { Metadata } from "next";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { OrderWizard } from "@/components/orders/order-wizard";
import { requireRole } from "@/lib/auth";
import { getShopSettings } from "@/lib/data/settings";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "New laundry order" };

export default async function NewCustomerOrderPage() {
  const profile = await requireRole(["customer"]);
  const supabase = await createClient();
  const [{ data: services }, settings] = await Promise.all([
    supabase.from("services").select("*").eq("is_active", true).order("name"),
    getShopSettings(),
  ]);

  return (
    <>
      <PageHeader
        title="New laundry order"
        description="Choose your services, tell us about your laundry, pick a schedule, then review before submitting."
      />
      {!services || services.filter((s) => s.category === "main").length === 0 ? (
        <EmptyState title="No services are available right now" description="Please check again later." />
      ) : (
        <OrderWizard
          services={services}
          settings={{
            pickup_enabled: settings.pickup_enabled,
            delivery_enabled: settings.delivery_enabled,
            delivery_fee: Number(settings.delivery_fee),
            booking_days_ahead: settings.booking_days_ahead,
          }}
          defaultAddress={profile.address ?? ""}
        />
      )}
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { PlusCircle } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { ServiceCard } from "@/components/services/service-card";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Laundry services" };

export default async function CustomerServicesPage() {
  const supabase = await createClient();
  // Only ACTIVE services are returned to customers (RLS policy on services).
  const { data } = await supabase.from("services").select("*").eq("is_active", true).order("name");
  const main = (data ?? []).filter((s) => s.category === "main");
  const addOns = (data ?? []).filter((s) => s.category === "add_on");

  return (
    <>
      <PageHeader
        title="Laundry services"
        description="Current rates. The final amount is based on the weight or item count confirmed by our staff."
        actions={
          <Button asChild>
            <Link href="/customer/orders/new">
              <PlusCircle aria-hidden /> Order now
            </Link>
          </Button>
        }
      />
      {main.length === 0 ? (
        <EmptyState title="No services available" description="Please check again later." />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {main.map((s) => (
            <ServiceCard key={s.id} service={s} />
          ))}
        </div>
      )}
      {addOns.length > 0 && (
        <>
          <h2 className="mt-10 mb-4 text-xl font-bold">Available add-ons</h2>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {addOns.map((s) => (
              <ServiceCard key={s.id} service={s} className="p-5" />
            ))}
          </div>
        </>
      )}
    </>
  );
}

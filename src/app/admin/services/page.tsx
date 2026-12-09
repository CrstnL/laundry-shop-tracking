import type { Metadata } from "next";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { EditServiceButton, NewServiceButton } from "@/components/admin/forms";
import { ConfirmAction } from "@/components/common/confirm-action";
import { EmptyState } from "@/components/common/empty-state";
import { InlineAction } from "@/components/common/inline-action";
import { PageHeader } from "@/components/layout/page-header";
import { priceText } from "@/components/services/service-card";
import { ServiceIcon } from "@/components/services/service-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { deleteService, setServiceActive } from "@/lib/actions/services";
import { createClient } from "@/lib/supabase/server";
import { formatTurnaround } from "@/lib/utils";

export const metadata: Metadata = { title: "Services and prices" };

export default async function AdminServicesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const q = sp.q?.trim().slice(0, 80);
  const show = ["active", "inactive"].includes(sp.show ?? "") ? sp.show : "all";
  const supabase = await createClient();
  let query = supabase.from("services").select("*").order("category").order("name");
  if (q) query = query.ilike("name", `%${q.replace(/[%_]/g, "")}%`);
  if (show !== "all") query = query.eq("is_active", show === "active");
  const { data: services, error } = await query;

  return (
    <>
      <PageHeader
        title="Services and prices"
        description="Prices are copied onto each order when it is placed, so changes here never alter existing orders."
        actions={<NewServiceButton />}
      />
      <form method="get" className="mb-5 flex flex-wrap gap-2 rounded-2xl bg-white p-4 shadow-sm" role="search">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search services"
          aria-label="Search services"
          className="border-input h-10 min-w-0 flex-1 rounded-md border px-3 text-sm"
        />
        <select name="show" defaultValue={show} aria-label="Availability" className="border-input h-10 rounded-md border bg-white px-2 text-sm">
          <option value="all">All</option>
          <option value="active">Available</option>
          <option value="inactive">Unavailable</option>
        </select>
        <Button type="submit">Filter</Button>
        {(q || show !== "all") && (
          <Button asChild variant="ghost">
            <Link href="/admin/services">Clear</Link>
          </Button>
        )}
      </form>

      {error ? (
        <EmptyState title="Could not load services" description="Please refresh the page." />
      ) : !services?.length ? (
        <EmptyState title="No services found" description="Add a service or change the filters." />
      ) : (
        <Card className="divide-y p-0">
          {services.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-4 p-4">
              <span className="bg-brand-ice text-brand-blue grid size-10 shrink-0 place-items-center rounded-xl">
                <ServiceIcon name={s.icon} className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  {s.name}
                  <Badge variant="secondary">{s.category === "main" ? "Main" : "Add-on"}</Badge>
                  {!s.is_active && <Badge variant="outline">Unavailable</Badge>}
                </p>
                <p className="text-muted-foreground text-sm">
                  {priceText(s)} · {formatTurnaround(s.turnaround_hours)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <EditServiceButton service={s} />
                <InlineAction action={setServiceActive} hidden={{ serviceId: s.id, active: String(!s.is_active) }}>
                  {s.is_active ? "Make unavailable" : "Make available"}
                </InlineAction>
                <ConfirmAction
                  action={deleteService}
                  hidden={{ serviceId: s.id }}
                  destructive
                  title={`Delete ${s.name}?`}
                  description="Only services never used in an order can be deleted. Used services should be made unavailable instead."
                  confirmLabel="Delete"
                  trigger={
                    <Button size="sm" variant="ghost" className="text-destructive">
                      <Trash2 aria-hidden /> <span className="sr-only">Delete {s.name}</span>
                    </Button>
                  }
                />
              </div>
            </div>
          ))}
        </Card>
      )}
    </>
  );
}

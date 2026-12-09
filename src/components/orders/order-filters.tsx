import Link from "next/link";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import type { OrderFilters } from "@/lib/data/orders";
import { ORDER_STATUSES, ORDER_STATUS_LABELS, PAYMENT_STATUSES, PAYMENT_STATUS_LABELS } from "@/types";

/**
 * Search and filter bar. It is a plain GET form: the filters go into the URL
 * (?q=…&status=…), the page reads them on the server and asks Supabase for
 * only the matching rows. Links with filters can be bookmarked and shared.
 */
export function OrderFiltersBar({
  basePath,
  filters,
  services,
  staff,
  showCustomer = false,
}: {
  basePath: string;
  filters: OrderFilters;
  services?: { id: string; name: string }[];
  staff?: { id: string; full_name: string }[];
  showCustomer?: boolean;
}) {
  const active = Object.entries(filters).some(([k, v]) => k !== "page" && v);
  return (
    <form method="get" action={basePath} className="mb-5 rounded-2xl bg-white p-4 shadow-sm" role="search">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="flt-q">Order reference</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input id="flt-q" name="q" defaultValue={filters.q} placeholder="LND-…" className="h-11 bg-white pl-9" />
          </div>
        </div>
        {showCustomer && (
          <div className="space-y-1.5">
            <Label htmlFor="flt-customer">Customer</Label>
            <Input
              id="flt-customer"
              name="customer"
              defaultValue={filters.customer}
              placeholder="Name, e-mail or phone"
              className="h-11 bg-white"
            />
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="flt-status">Order status</Label>
          <NativeSelect id="flt-status" name="status" defaultValue={filters.status ?? ""}>
            <option value="">All statuses</option>
            <option value="active">All active (not finished)</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {ORDER_STATUS_LABELS[s]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="flt-payment">Payment status</Label>
          <NativeSelect id="flt-payment" name="payment" defaultValue={filters.payment ?? ""}>
            <option value="">All payment statuses</option>
            {PAYMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {PAYMENT_STATUS_LABELS[s]}
              </option>
            ))}
          </NativeSelect>
        </div>
        {services && (
          <div className="space-y-1.5">
            <Label htmlFor="flt-service">Service</Label>
            <NativeSelect id="flt-service" name="service" defaultValue={filters.service ?? ""}>
              <option value="">All services</option>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </NativeSelect>
          </div>
        )}
        {staff && (
          <div className="space-y-1.5">
            <Label htmlFor="flt-staff">Assigned staff</Label>
            <NativeSelect id="flt-staff" name="staff" defaultValue={filters.staff ?? ""}>
              <option value="">Any staff</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name}
                </option>
              ))}
            </NativeSelect>
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="flt-from">From date</Label>
          <Input id="flt-from" type="date" name="from" defaultValue={filters.from} className="h-11 bg-white" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="flt-to">To date</Label>
          <Input id="flt-to" type="date" name="to" defaultValue={filters.to} className="h-11 bg-white" />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="submit">
          <Search aria-hidden /> Apply filters
        </Button>
        {active && (
          <Button asChild variant="ghost">
            <Link href={basePath}>
              <X aria-hidden /> Clear
            </Link>
          </Button>
        )}
      </div>
    </form>
  );
}

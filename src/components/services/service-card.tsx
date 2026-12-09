import { Clock, Tag } from "lucide-react";
import { ServiceIcon } from "@/components/services/service-icon";
import { cn, formatPeso, formatTurnaround } from "@/lib/utils";
import { PRICING_UNIT_LABELS, type PricingUnit, type Service } from "@/types";

/** Price text from the database values, e.g. "₱35.00 per kg · min ₱175.00". */
export function priceText(s: Pick<Service, "pricing_unit" | "rate" | "minimum_charge">) {
  if (s.pricing_unit === "quotation" || s.rate == null) return "Price after inspection";
  const unit = PRICING_UNIT_LABELS[s.pricing_unit as PricingUnit];
  return `${formatPeso(s.rate)} ${s.pricing_unit === "flat" ? "" : unit}`.trim();
}

/** Service card used on the public homepage and the customer's Services page. */
export function ServiceCard({ service, className }: { service: Service; className?: string }) {
  const isAddOn = service.category === "add_on";
  return (
    <article
      className={cn(
        "group flex h-full flex-col rounded-3xl bg-white p-6 shadow-sm ring-1 ring-brand-ice transition hover:-translate-y-1 hover:shadow-xl hover:shadow-brand-sky/15",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <span
          className={cn(
            "grid size-14 place-items-center rounded-2xl text-white shadow-md",
            isAddOn
              ? "bg-gradient-to-br from-brand-teal to-brand-sky shadow-brand-teal/25"
              : "bg-gradient-to-br from-brand-sky to-brand-blue shadow-brand-sky/30",
          )}
        >
          <ServiceIcon name={service.icon} className="size-7" />
        </span>
        <span
          className={cn(
            "rounded-full px-2.5 py-1 text-xs font-semibold",
            service.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600",
          )}
        >
          {service.is_active ? "Available" : "Unavailable"}
        </span>
      </div>
      <h3 className="mt-5 text-lg font-bold">{service.name}</h3>
      {service.description && <p className="mt-2 flex-1 text-sm text-muted-foreground">{service.description}</p>}
      <dl className="mt-5 space-y-2 border-t pt-4 text-sm">
        <div className="flex items-center justify-between gap-2">
          <dt className="flex items-center gap-1.5 text-muted-foreground">
            <Tag className="size-4" aria-hidden /> {isAddOn ? "Add-on price" : "Price"}
          </dt>
          <dd className="text-right font-bold text-brand-blue">{priceText(service)}</dd>
        </div>
        {Number(service.minimum_charge) > 0 && (
          <div className="flex items-center justify-between gap-2">
            <dt className="pl-5.5 text-muted-foreground">Minimum charge</dt>
            <dd className="font-medium">{formatPeso(service.minimum_charge)}</dd>
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <dt className="flex items-center gap-1.5 text-muted-foreground">
            <Clock className="size-4" aria-hidden /> Ready in about
          </dt>
          <dd className="font-medium">{formatTurnaround(service.turnaround_hours)}</dd>
        </div>
      </dl>
    </article>
  );
}

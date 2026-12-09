import Link from "next/link";
import { WashingMachine } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Wordmark for the laundry shop. The name (and optional logo image) come from
 * Admin → Settings, so the owner can rebrand without touching code.
 */
export function Logo({
  className,
  href = "/",
  name = "FreshFold Laundry",
  logoUrl,
  subtitle = "Laundry & Tracking",
}: {
  className?: string;
  href?: string;
  name?: string;
  logoUrl?: string | null;
  subtitle?: string;
}) {
  return (
    <Link href={href} className={cn("inline-flex min-w-0 items-center gap-2 font-bold text-brand-navy", className)}>
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- owner-provided URL, size is fixed
        <img src={logoUrl} alt="" className="size-9 shrink-0 rounded-xl object-cover" />
      ) : (
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-sky to-brand-teal text-white shadow-md shadow-brand-sky/30">
          <WashingMachine className="size-5" aria-hidden />
        </span>
      )}
      <span className="min-w-0 leading-tight">
        <span className="block truncate text-base">{name}</span>
        <span className="block text-[11px] font-medium tracking-wide text-muted-foreground">{subtitle}</span>
      </span>
    </Link>
  );
}

import Link from "next/link";
import { WashingMachine } from "lucide-react";
import { cn } from "@/lib/utils";

/** Original wordmark for the laundry shop (not based on any existing brand). */
export function Logo({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2 font-bold text-brand-navy", className)}>
      <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-brand-sky to-brand-teal text-white shadow-md shadow-brand-sky/30">
        <WashingMachine className="size-5" aria-hidden />
      </span>
      <span className="leading-tight">
        <span className="block text-base">FreshFold</span>
        <span className="block text-[11px] font-medium tracking-wide text-muted-foreground">
          Laundry &amp; Tracking
        </span>
      </span>
    </Link>
  );
}

import {
  Bed,
  Droplets,
  Flower2,
  Footprints,
  Package,
  Shield,
  Shirt,
  Sparkles,
  WashingMachine,
  Wind,
  Zap,
  type LucideProps,
} from "lucide-react";
import { cn } from "@/lib/utils";

/** Clothes iron in the same 24×24 line style as Lucide (Lucide has no iron icon). */
function Iron(props: LucideProps) {
  const { className, strokeWidth = 2, ...rest } = props;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...(rest as React.SVGProps<SVGSVGElement>)}
    >
      <path d="M2 18h19v-3a5 5 0 0 0-5-5H8a6 6 0 0 0-6 6z" />
      <path d="M9 10V7h9" />
      <path d="M7 14h.01" />
    </svg>
  );
}

const ICONS = {
  shirt: Shirt,
  "washing-machine": WashingMachine,
  sparkles: Sparkles,
  iron: Iron,
  bed: Bed,
  footprints: Footprints,
  droplets: Droplets,
  wind: Wind,
  zap: Zap,
  flower: Flower2,
  package: Package,
  shield: Shield,
} as const;

/** Icon chosen by the admin for a service (stored in services.icon). */
export function ServiceIcon({ name, className }: { name: string | null | undefined; className?: string }) {
  const Icon = ICONS[(name ?? "shirt") as keyof typeof ICONS] ?? Shirt;
  return <Icon className={cn("size-6", className)} aria-hidden />;
}

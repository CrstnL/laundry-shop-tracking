import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Merge Tailwind class names, letting later classes override earlier ones (shadcn/ui helper). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Format a number as Philippine pesos, e.g. 1234.5 → "₱1,234.50". */
export function formatPeso(value: number | string | null | undefined) {
  const amount = Number(value ?? 0);
  return new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(amount);
}

/** Format a timestamp in Philippine time, e.g. "Dec 10, 2026, 2:15 PM". */
export function formatDateTime(value: string | Date | null | undefined) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Manila",
  }).format(new Date(value));
}

/** Date only in Philippine time, e.g. "Dec 10, 2026". */
export function formatDate(value: string | Date | null | undefined) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" }).format(new Date(value));
}

/** Time only in Philippine time, e.g. "2:15 PM". */
export function formatTime(value: string | Date | null | undefined) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-PH", { timeStyle: "short", timeZone: "Asia/Manila" }).format(new Date(value));
}

/** Today's date in the Philippines as YYYY-MM-DD (for date inputs and filters). */
export function manilaToday(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(d);
}

/** "YYYY-MM-DD" in Manila → ISO timestamp of that day's start (or next day's start when endOfDay). */
export function manilaDayBoundary(day: string, endOfDay = false) {
  const start = new Date(`${day}T00:00:00+08:00`);
  return new Date(start.getTime() + (endOfDay ? 86_400_000 : 0)).toISOString();
}

/** Short quantity text for an order line, e.g. "6.4 kg", "3 pcs", "1 load". */
export function formatQuantity(value: number | null | undefined, unit: string) {
  if (value == null) return "—";
  const n = Number(value);
  switch (unit) {
    case "per_kg":
      return `${n} kg`;
    case "per_piece":
      return `${n} ${n === 1 ? "pc" : "pcs"}`;
    case "per_load":
      return `${n} ${n === 1 ? "load" : "loads"}`;
    default:
      return "—";
  }
}

/** Turnaround hours as friendly text, e.g. 24 → "1 day", 8 → "8 hours". */
export function formatTurnaround(hours: number) {
  if (hours % 24 === 0) {
    const days = hours / 24;
    return `${days} ${days === 1 ? "day" : "days"}`;
  }
  return `${hours} ${hours === 1 ? "hour" : "hours"}`;
}

/** ISO timestamp `ms` milliseconds from now (server-side request time). */
export function isoFromNow(ms = 0) {
  return new Date(Date.now() + ms).toISOString();
}

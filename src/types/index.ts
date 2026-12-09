/**
 * Shared application types.
 * The string unions below mirror the CHECK constraints in supabase/schema.sql,
 * so TypeScript catches typos like "proccessing" at compile time.
 */
import type { Tables } from "./database";

export type { Database, Json, Tables, TablesInsert, TablesUpdate } from "./database";

export const USER_ROLES = ["customer", "staff", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ORDER_STATUSES = [
  "submitted",
  "accepted",
  "received",
  "inspected",
  "processing",
  "quality_check",
  "ready_for_pickup",
  "out_for_delivery",
  "released",
  "cancelled",
  "on_hold",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = ["unpaid", "partially_paid", "paid", "refunded"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PRICING_UNITS = ["per_kg", "per_piece", "per_load", "flat", "quotation"] as const;
export type PricingUnit = (typeof PRICING_UNITS)[number];

export const PAYMENT_METHODS = ["cash", "gcash", "maya", "bank_transfer", "card"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const RELEASE_METHODS = ["pickup", "delivery"] as const;
export type ReleaseMethod = (typeof RELEASE_METHODS)[number];

/** Human-friendly labels shown in the UI. */
export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  submitted: "Submitted",
  accepted: "Accepted",
  received: "Received at Shop",
  inspected: "Weighed / Inspected",
  processing: "Processing",
  quality_check: "Quality Check",
  ready_for_pickup: "Ready for Pickup",
  out_for_delivery: "Out for Delivery",
  released: "Released / Delivered",
  cancelled: "Cancelled",
  on_hold: "On Hold",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: "Unpaid",
  partially_paid: "Partially Paid",
  paid: "Paid",
  refunded: "Refunded",
};

export const PRICING_UNIT_LABELS: Record<PricingUnit, string> = {
  per_kg: "per kg",
  per_piece: "per piece",
  per_load: "per load",
  flat: "flat fee",
  quotation: "by quotation",
};

/** Convenience row types. */
export type Profile = Omit<Tables<"profiles">, "role"> & { role: UserRole };
export type Service = Tables<"services">;
export type Order = Tables<"orders">;
export type OrderLine = Tables<"order_services">;
export type OrderFinancials = Tables<"order_financials">;
export type OrderStatusLog = Tables<"order_status_logs">;
export type Payment = Tables<"payments">;
export type Notification = Tables<"notifications">;

/** Shape returned by public.get_admin_dashboard_summary(). */
export interface AdminDashboardSummary {
  period: { from: string; to: string };
  orders_in_period: number;
  orders_today: number;
  pending_acceptance: number;
  in_process: number;
  ready_for_release: number;
  on_hold: number;
  revenue_in_period: number;
  revenue_today: number;
  outstanding_balance: number;
  payments_to_verify: number;
  orders_by_status: Partial<Record<OrderStatus, number>>;
  popular_services: { name: string; order_count: number }[];
}

/** Shape returned by public.get_staff_dashboard_summary(). */
export interface StaffDashboardSummary {
  assigned_active: number;
  to_receive: number;
  processing: number;
  quality_check: number;
  ready: number;
  on_hold: number;
  completed_today: number;
}

/** Standard result for Server Actions used by forms. */
export type ActionResult = {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  /** Non-secret values the user typed, sent back so the form is refilled after an error. */
  values?: Record<string, string>;
};

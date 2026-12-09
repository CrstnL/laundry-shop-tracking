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
export type ShopSettings = Tables<"shop_settings">;
export type OperatingHours = Tables<"operating_hours">;
export type LaundryIntake = Tables<"laundry_intakes">;
export type ProcessingUpdate = Tables<"order_processing_updates">;
export type QualityCheck = Tables<"quality_checks">;
export type OrderAssignment = Tables<"order_assignments">;

/* ---------------------------- Part 2 constants ---------------------------- */

export const COLLECTION_METHODS = ["drop_off", "pickup"] as const;
export type CollectionMethod = (typeof COLLECTION_METHODS)[number];
export const COLLECTION_METHOD_LABELS: Record<CollectionMethod, string> = {
  drop_off: "I will drop off my laundry",
  pickup: "Pick up from my address",
};
export const RELEASE_METHOD_LABELS: Record<ReleaseMethod, string> = {
  pickup: "I will collect at the shop",
  delivery: "Deliver to my address",
};

export const FRAGRANCES = ["unscented", "light", "fresh", "floral"] as const;
export type Fragrance = (typeof FRAGRANCES)[number];
export const FRAGRANCE_LABELS: Record<Fragrance, string> = {
  unscented: "Unscented",
  light: "Light scent",
  fresh: "Fresh / clean scent",
  floral: "Floral scent",
};

export const PROCESSING_STAGES = [
  "washing",
  "drying",
  "folding",
  "ironing",
  "special_treatment",
  "packaging",
] as const;
export type ProcessingStage = (typeof PROCESSING_STAGES)[number];
export const PROCESSING_STAGE_LABELS: Record<ProcessingStage, string> = {
  washing: "Washing",
  drying: "Drying",
  folding: "Folding",
  ironing: "Ironing",
  special_treatment: "Special Treatment",
  packaging: "Packaging",
};

export const ASSIGNMENT_TASKS = ["intake", "processing", "quality_check", "release"] as const;
export type AssignmentTask = (typeof ASSIGNMENT_TASKS)[number];
export const ASSIGNMENT_TASK_LABELS: Record<AssignmentTask, string> = {
  intake: "Intake & inspection",
  processing: "Processing",
  quality_check: "Quality check",
  release: "Release / delivery",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Cash",
  gcash: "GCash",
  maya: "Maya",
  bank_transfer: "Bank transfer",
  card: "Card",
};

export const NOTIFICATION_TYPES = ["order", "status", "processing", "payment", "assignment", "general"] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const SERVICE_ICONS = [
  "shirt",
  "washing-machine",
  "sparkles",
  "iron",
  "bed",
  "footprints",
  "droplets",
  "wind",
  "zap",
  "flower",
  "package",
  "shield",
] as const;
export type ServiceIcon = (typeof SERVICE_ICONS)[number];

/**
 * Allowed next statuses — a copy of private.is_valid_status_transition() in
 * the database, used only to decide which buttons to show. The database
 * still checks every change.
 */
export const NEXT_STATUSES: Record<OrderStatus, OrderStatus[]> = {
  submitted: ["accepted", "cancelled"],
  accepted: ["received", "on_hold", "cancelled"],
  received: ["inspected", "on_hold", "cancelled"],
  inspected: ["processing", "on_hold", "cancelled"],
  processing: ["quality_check", "on_hold"],
  quality_check: ["ready_for_pickup", "processing", "on_hold"],
  ready_for_pickup: ["released", "out_for_delivery", "on_hold"],
  out_for_delivery: ["released", "ready_for_pickup"],
  on_hold: [],
  released: [],
  cancelled: [],
};

/** Statuses grouped for dashboards and filters. */
export const ACTIVE_STATUSES: OrderStatus[] = [
  "submitted",
  "accepted",
  "received",
  "inspected",
  "processing",
  "quality_check",
  "ready_for_pickup",
  "out_for_delivery",
  "on_hold",
];
export const IN_PROCESS_STATUSES: OrderStatus[] = ["accepted", "received", "inspected", "processing", "quality_check"];

export function isOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === "string" && (ORDER_STATUSES as readonly string[]).includes(value);
}
export function isPaymentStatus(value: unknown): value is PaymentStatus {
  return typeof value === "string" && (PAYMENT_STATUSES as readonly string[]).includes(value);
}

/** Shape returned by public.get_admin_dashboard_summary(). */
export interface AdminDashboardSummary {
  period: { from: string; to: string };
  total_orders: number;
  completed_orders: number;
  revenue_total: number;
  staff_workload: { id: string; full_name: string; active_orders: number }[];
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

/** Shape returned by public.get_admin_report(). */
export interface AdminReport {
  period: { from: string; to: string };
  totals: { orders: number; completed: number; cancelled: number; collected: number; refunded: number; outstanding: number };
  daily: { day: string; orders: number; completed: number; cancelled: number; revenue: number }[];
  status_distribution: Partial<Record<OrderStatus, number>>;
  services: { name: string; pricing_unit: PricingUnit; order_count: number; quantity: number; sales: number }[];
  staff: {
    full_name: string;
    active_orders: number;
    processing_steps: number;
    quality_checks: number;
    bags_received: number;
    orders_completed: number;
  }[];
  cancelled: { reference_no: string; customer: string; reason: string | null; created_at: string }[];
  outstanding: {
    order_id: string;
    reference_no: string;
    customer: string;
    status: OrderStatus;
    total_due: number;
    balance: number;
  }[];
}

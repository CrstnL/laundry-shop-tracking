import "server-only";

import { createClient } from "@/lib/supabase/server";
import { manilaDayBoundary } from "@/lib/utils";
import { isOrderStatus, isPaymentStatus, type OrderStatus, type PaymentStatus } from "@/types";

/*
 * Order queries shared by the customer, staff and admin screens.
 * They always run with the signed-in user's session, so Row Level Security
 * decides which orders come back: a customer only ever gets their own.
 */

export const PAGE_SIZE = 10;

export type OrderFilters = {
  q?: string; // reference number
  customer?: string; // name, e-mail or phone (admin)
  service?: string; // service id
  status?: string;
  payment?: string;
  staff?: string; // assigned staff id (admin)
  from?: string; // YYYY-MM-DD (Philippine date)
  to?: string;
  page: number;
  /** Set by code only (customer detail page), never read from the URL. */
  customerId?: string;
};

export function readFilters(sp: Record<string, string | string[] | undefined>): OrderFilters {
  const one = (k: string) => {
    const v = sp[k];
    const s = (Array.isArray(v) ? v[0] : v)?.trim();
    return s ? s.slice(0, 100) : undefined;
  };
  const date = (k: string) => {
    const v = one(k);
    return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined;
  };
  const page = Number(one("page"));
  return {
    q: one("q"),
    customer: one("customer"),
    service: one("service"),
    status: isOrderStatus(one("status")) || one("status") === "active" ? one("status") : undefined,
    payment: isPaymentStatus(one("payment")) ? one("payment") : undefined,
    staff: one("staff"),
    from: date("from"),
    to: date("to"),
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

export type OrderListRow = {
  id: string;
  reference_no: string;
  created_at: string;
  status: OrderStatus;
  estimated_completion: string | null;
  preferred_schedule: string | null;
  customer_name: string | null;
  services: string[];
  total_due: number;
  balance: number;
  payment_status: PaymentStatus;
  has_unpriced_items: boolean;
};

const UUID = /^[0-9a-f-]{36}$/i;
/** An id that never exists, used when a filter matches nothing. */
const NO_MATCH = "00000000-0000-0000-0000-000000000000";

/** Filtered, paginated order list. Filtering happens in PostgreSQL, not in the browser. */
export async function listOrders(filters: OrderFilters): Promise<{ rows: OrderListRow[]; total: number }> {
  const supabase = await createClient();

  // Filters that need another table are turned into a list of order ids first.
  let idFilter: string[] | null = null;
  const narrow = (ids: string[]) => {
    idFilter = idFilter === null ? ids : idFilter.filter((id) => ids.includes(id));
  };

  if (filters.payment) {
    const { data } = await supabase.from("order_financials").select("order_id").eq("payment_status", filters.payment);
    narrow((data ?? []).map((r) => r.order_id!).filter(Boolean));
  }
  if (filters.service && UUID.test(filters.service)) {
    const { data } = await supabase.from("order_services").select("order_id").eq("service_id", filters.service);
    narrow((data ?? []).map((r) => r.order_id));
  }
  if (filters.staff && UUID.test(filters.staff)) {
    const { data } = await supabase
      .from("order_assignments")
      .select("order_id")
      .eq("staff_id", filters.staff)
      .eq("is_active", true);
    narrow((data ?? []).map((r) => r.order_id));
  }

  let query = supabase
    .from("orders")
    .select(
      "id, reference_no, created_at, status, estimated_completion, preferred_schedule, customer:profiles!orders_customer_id_fkey(full_name), order_services(services(name))",
      { count: "exact" },
    )
    .order("created_at", { ascending: false });

  if (filters.q) query = query.ilike("reference_no", `%${filters.q.replace(/[%_]/g, "")}%`);
  if (filters.status === "active") query = query.not("status", "in", "(released,cancelled)");
  else if (filters.status) query = query.eq("status", filters.status);
  if (filters.from) query = query.gte("created_at", manilaDayBoundary(filters.from));
  if (filters.to) query = query.lt("created_at", manilaDayBoundary(filters.to, true));
  if (filters.customerId && UUID.test(filters.customerId)) query = query.eq("customer_id", filters.customerId);
  if (filters.customer) {
    const term = filters.customer.replace(/[%_,()]/g, "");
    const { data: people } = await supabase
      .from("profiles")
      .select("id")
      .or(`full_name.ilike.%${term}%,email.ilike.%${term}%,phone.ilike.%${term}%`)
      .limit(200);
    const ids = (people ?? []).map((p) => p.id);
    query = query.in("customer_id", ids.length ? ids : [NO_MATCH]);
  }
  if (idFilter !== null) {
    const ids = idFilter as string[];
    query = query.in("id", ids.length ? ids : [NO_MATCH]);
  }

  const from = (filters.page - 1) * PAGE_SIZE;
  const { data, count } = await query.range(from, from + PAGE_SIZE - 1);
  const orders = data ?? [];

  const { data: money } = orders.length
    ? await supabase
        .from("order_financials")
        .select("order_id, total_due, balance, payment_status, has_unpriced_items")
        .in(
          "order_id",
          orders.map((o) => o.id),
        )
    : { data: [] };

  const rows: OrderListRow[] = orders.map((o) => {
    const f = money?.find((m) => m.order_id === o.id);
    return {
      id: o.id,
      reference_no: o.reference_no,
      created_at: o.created_at,
      status: o.status as OrderStatus,
      estimated_completion: o.estimated_completion,
      preferred_schedule: o.preferred_schedule,
      customer_name: o.customer?.full_name ?? null,
      services: (o.order_services ?? []).map((l) => l.services?.name).filter((n): n is string => Boolean(n)),
      total_due: Number(f?.total_due ?? 0),
      balance: Number(f?.balance ?? 0),
      payment_status: (f?.payment_status ?? "unpaid") as PaymentStatus,
      has_unpriced_items: Boolean(f?.has_unpriced_items),
    };
  });
  return { rows, total: count ?? 0 };
}

/** Everything needed for an order detail page. Returns null when RLS hides the order. */
export async function getOrderDetail(orderId: string) {
  if (!UUID.test(orderId)) return null;
  const supabase = await createClient();
  const { data: order } = await supabase
    .from("orders")
    .select("*, customer:profiles!orders_customer_id_fkey(id, full_name, email, phone, address)")
    .eq("id", orderId)
    .maybeSingle();
  if (!order) return null;

  const [lines, financials, logs, intakes, payments, updates] = await Promise.all([
    supabase
      .from("order_services")
      .select("*, service:services(id, name, category, icon, pricing_unit)")
      .eq("order_id", orderId)
      .order("created_at"),
    supabase.from("order_financials").select("*").eq("order_id", orderId).maybeSingle(),
    supabase
      .from("order_status_logs")
      .select("*, actor:profiles!order_status_logs_changed_by_fkey(full_name, role)")
      .eq("order_id", orderId)
      .order("created_at")
      .order("id"),
    supabase.from("laundry_intakes").select("*").eq("order_id", orderId).order("received_at"),
    supabase.from("payments").select("*").eq("order_id", orderId).order("paid_at", { ascending: false }),
    supabase
      .from("order_processing_updates")
      .select("*, actor:profiles!order_processing_updates_recorded_by_fkey(full_name)")
      .eq("order_id", orderId)
      .order("created_at"),
  ]);

  return {
    order,
    customer: order.customer,
    lines: lines.data ?? [],
    financials: financials.data,
    logs: logs.data ?? [],
    intakes: intakes.data ?? [],
    payments: payments.data ?? [],
    updates: updates.data ?? [],
  };
}

export type OrderDetail = NonNullable<Awaited<ReturnType<typeof getOrderDetail>>>;

/** Filters without the page number, for building pagination links. */
export function filterParams(f: OrderFilters): Record<string, string | undefined> {
  return { q: f.q, customer: f.customer, service: f.service, status: f.status, payment: f.payment, staff: f.staff, from: f.from, to: f.to };
}

/** Staff/admin extras for an order: assignments, quality checks and intake corrections. RLS limits who sees them. */
export async function getOrderWorkData(orderId: string) {
  const supabase = await createClient();
  const [assignments, checks, revisions] = await Promise.all([
    supabase
      .from("order_assignments")
      .select("*, staff:profiles!order_assignments_staff_id_fkey(id, full_name)")
      .eq("order_id", orderId)
      .order("assigned_at", { ascending: false }),
    supabase
      .from("quality_checks")
      .select("*, checker:profiles!quality_checks_checked_by_fkey(full_name)")
      .eq("order_id", orderId)
      .order("created_at", { ascending: false }),
    supabase
      .from("laundry_intake_revisions")
      .select("*, editor:profiles!laundry_intake_revisions_changed_by_fkey(full_name)")
      .eq("order_id", orderId)
      .order("changed_at", { ascending: false }),
  ]);
  return { assignments: assignments.data ?? [], checks: checks.data ?? [], revisions: revisions.data ?? [] };
}

/** The stage an on-hold order was paused in (it must resume there). */
export function pausedFrom(logs: { to_status: string; from_status: string | null }[]) {
  return [...logs].reverse().find((l) => l.to_status === "on_hold")?.from_status ?? null;
}

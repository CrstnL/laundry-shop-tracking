import type { OrderDetail } from "@/lib/data/orders";

/*
 * Builds the customer's tracking timeline ONLY from records in the database:
 *   - order_status_logs        (submitted, accepted, received, … released)
 *   - order_processing_updates (washing, drying, folding, ironing …)
 * A step is "done" only when a matching record exists. Steps that do not
 * apply to this order (e.g. delivery for a pickup order, drying for dry
 * cleaning that skipped it) are left out instead of being faked.
 */

export type TimelineStep = {
  key: string;
  label: string;
  state: "done" | "current" | "upcoming";
  at?: string;
  note?: string | null;
};

export function buildTimeline(d: Pick<OrderDetail, "order" | "logs" | "updates" | "lines">): TimelineStep[] {
  const { order, logs, updates, lines } = d;
  const reached = (status: string) => logs.find((l) => l.to_status === status);
  const lastReached = (status: string) => [...logs].reverse().find((l) => l.to_status === status);
  const update = (...stages: string[]) => [...updates].reverse().find((u) => stages.includes(u.stage));

  // Which processing steps apply? Wash-type services need drying and folding;
  // ironing applies when an ironing service is ordered or was recorded.
  const names = lines.map((l) => (l.service?.name ?? "").toLowerCase());
  const washType = lines.some((l) => ["per_kg", "per_load"].includes(l.pricing_unit));
  const ironing = names.some((n) => n.includes("iron")) || Boolean(update("ironing"));
  const processingDone = ["quality_check", "ready_for_pickup", "out_for_delivery", "released"].includes(order.status) ||
    Boolean(reached("quality_check"));

  const steps: TimelineStep[] = [];
  const add = (key: string, label: string, at?: string, note?: string | null) =>
    steps.push({ key, label, state: at ? "done" : "upcoming", at, note });

  const s = (status: string) => reached(status);
  add("submitted", "Order Submitted", s("submitted")?.created_at, s("submitted")?.remarks);
  add("accepted", "Order Accepted", s("accepted")?.created_at, s("accepted")?.remarks);
  add("received", "Received at Shop", s("received")?.created_at, s("received")?.remarks);
  add("inspected", "Weighed / Inspected", s("inspected")?.created_at, s("inspected")?.remarks);

  const washing = update("washing");
  const startedProcessing = s("processing");
  add(
    "washing",
    "Washing / Processing",
    washing?.created_at ?? (processingDone ? startedProcessing?.created_at : undefined),
    washing?.notes ?? startedProcessing?.remarks,
  );
  const drying = update("drying");
  if (drying || (washType && !processingDone)) add("drying", "Drying", drying?.created_at, drying?.notes);
  const folding = update("folding", "ironing");
  if (folding || ((washType || ironing) && !processingDone)) {
    add("folding", ironing ? "Folding / Ironing" : "Folding", folding?.created_at, folding?.notes);
  }
  const special = update("special_treatment");
  if (special) add("special", "Special Treatment", special.created_at, special.notes);

  add("quality_check", "Quality Check", lastReached("ready_for_pickup") ? lastReached("quality_check")?.created_at : undefined);
  add(
    "ready",
    order.release_method === "delivery" ? "Ready for Delivery" : "Ready for Pickup",
    lastReached("ready_for_pickup")?.created_at,
  );
  if (order.release_method === "delivery") add("out", "Out for Delivery", s("out_for_delivery")?.created_at);
  add("released", order.release_method === "delivery" ? "Delivered" : "Released", s("released")?.created_at, s("released")?.remarks);

  // The first step that is not done is the one in progress — unless the order is finished/cancelled.
  if (!["released", "cancelled"].includes(order.status)) {
    const firstOpen = steps.findIndex((st) => st.state !== "done");
    if (firstOpen > 0 && order.status !== "on_hold") steps[firstOpen].state = "current";
  }
  // Keep the timeline consistent: anything after an unfinished step is upcoming.
  return steps;
}

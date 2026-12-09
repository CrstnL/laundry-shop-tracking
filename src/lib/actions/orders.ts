"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { done, fail, formValues, friendlyDbError, text } from "@/lib/actions/helpers";
import {
  assignmentSchema,
  fieldErrorsFrom,
  intakeSchema,
  orderDetailsSchema,
  placeOrderSchema,
  processingStepSchema,
  qualityCheckSchema,
  updateStatusSchema,
} from "@/lib/validation";
import { ORDER_STATUS_LABELS, type ActionResult } from "@/types";

/*
 * Server Actions for orders.
 * Each one: (1) checks the role for a friendly redirect, (2) validates input
 * with Zod, (3) calls Supabase AS THE LOGGED-IN USER. RLS policies and
 * triggers in the database make the final decision, so a tampered request
 * cannot do more than the user's role allows.
 */

const refresh = () => revalidatePath("/", "layout");

// ---------------------------------------------------------------------------
// Place an order (customer, or admin encoding a walk-in)
// ---------------------------------------------------------------------------
export async function placeOrder(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const profile = await requireRole(["customer", "admin"]);

  let items: unknown;
  try {
    items = JSON.parse(String(formData.get("items") ?? "[]"));
  } catch {
    items = [];
  }

  const parsed = placeOrderSchema.safeParse({
    clientRequestId: formData.get("clientRequestId"),
    customerId: profile.role === "admin" ? text(formData, "customerId") : undefined,
    items,
    collectionMethod: formData.get("collectionMethod") ?? "drop_off",
    releaseMethod: formData.get("releaseMethod") ?? "pickup",
    deliveryAddress: text(formData, "deliveryAddress"),
    preferredSchedule: text(formData, "preferredSchedule"),
    specialInstructions: text(formData, "specialInstructions"),
    fragrancePreference: text(formData, "fragrancePreference"),
    handlingNotes: text(formData, "handlingNotes"),
    estimatedBags: text(formData, "estimatedBags"),
    recipientName: text(formData, "recipientName"),
    recipientPhone: text(formData, "recipientPhone"),
  });
  if (!parsed.success) {
    return fail("Please check your order details.", { fieldErrors: fieldErrorsFrom(parsed.error) });
  }
  if (profile.role === "admin" && !parsed.data.customerId) {
    return fail("Choose the customer for this walk-in order.", { fieldErrors: { customerId: ["Choose a customer."] } });
  }

  const d = parsed.data;
  const supabase = await createClient();
  const { data: order, error } = await supabase.rpc("place_order", {
    p_client_request_id: d.clientRequestId,
    p_items: d.items.map((i) => ({
      service_id: i.serviceId,
      estimated_quantity: i.estimatedQuantity ?? null,
      notes: i.notes ?? null,
    })),
    p_release_method: d.releaseMethod,
    p_collection_method: d.collectionMethod,
    p_delivery_address: d.deliveryAddress,
    p_preferred_schedule: d.preferredSchedule,
    p_special_instructions: d.specialInstructions,
    p_fragrance_preference: d.fragrancePreference,
    p_handling_notes: d.handlingNotes,
    p_estimated_bags: d.estimatedBags,
    p_recipient_name: d.recipientName,
    p_recipient_phone: d.recipientPhone,
    p_customer_id: profile.role === "admin" ? d.customerId : undefined,
  });
  if (error || !order) return fail(friendlyDbError(error));

  refresh();
  redirect(profile.role === "admin" ? `/admin/orders/${order.id}?created=1` : `/customer/orders/${order.id}?placed=1`);
}

// ---------------------------------------------------------------------------
// Change status (accept, receive, process, hold, cancel, release …)
// ---------------------------------------------------------------------------
export async function changeOrderStatus(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireRole(["customer", "staff", "admin"]);
  const parsed = updateStatusSchema.safeParse({
    orderId: formData.get("orderId"),
    newStatus: formData.get("newStatus"),
    remarks: text(formData, "remarks"),
    reason: text(formData, "reason"),
  });
  if (!parsed.success) {
    const errors = fieldErrorsFrom(parsed.error);
    return fail(errors.reason?.[0] ?? "Invalid request.", { fieldErrors: errors });
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_order_status", {
    p_order_id: parsed.data.orderId,
    p_new_status: parsed.data.newStatus,
    p_remarks: parsed.data.remarks,
    p_reason: parsed.data.reason,
  });
  if (error) return fail(friendlyDbError(error));

  refresh();
  return done(`Order updated to "${ORDER_STATUS_LABELS[parsed.data.newStatus]}".`);
}

// ---------------------------------------------------------------------------
// Admin: edit order details (discount, fees, address, completion time)
// ---------------------------------------------------------------------------
export async function updateOrderDetails(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireRole(["admin"]);
  const parsed = orderDetailsSchema.safeParse({
    orderId: formData.get("orderId"),
    releaseMethod: formData.get("releaseMethod"),
    collectionMethod: formData.get("collectionMethod"),
    deliveryAddress: text(formData, "deliveryAddress"),
    discountAmount: formData.get("discountAmount") || 0,
    deliveryFee: formData.get("deliveryFee") || 0,
    estimatedCompletion: text(formData, "estimatedCompletion"),
    specialInstructions: text(formData, "specialInstructions"),
    handlingNotes: text(formData, "handlingNotes"),
  });
  if (!parsed.success) {
    return fail("Please fix the highlighted fields.", {
      fieldErrors: fieldErrorsFrom(parsed.error),
      values: formValues(formData),
    });
  }
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase
    .from("orders")
    .update({
      release_method: d.releaseMethod,
      collection_method: d.collectionMethod,
      delivery_address: d.deliveryAddress ?? null,
      discount_amount: d.discountAmount,
      delivery_fee: d.deliveryFee,
      // datetime-local values are Philippine time
      estimated_completion: d.estimatedCompletion ? new Date(`${d.estimatedCompletion}:00+08:00`).toISOString() : null,
      special_instructions: d.specialInstructions ?? null,
      handling_notes: d.handlingNotes ?? null,
    })
    .eq("id", d.orderId);
  if (error) return fail(friendlyDbError(error), { values: formValues(formData) });

  refresh();
  return done("Order details saved.");
}

// ---------------------------------------------------------------------------
// Staff/admin: confirm actual quantities; admin: set quoted prices
// Form fields: qty:<lineId> and (admin) rate:<lineId>
// ---------------------------------------------------------------------------
export async function confirmQuantities(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const profile = await requireRole(["staff", "admin"]);
  const orderId = String(formData.get("orderId") ?? "");
  const supabase = await createClient();
  const updates: { id: string; confirmed_quantity?: number | null; applied_rate?: number }[] = [];
  const fieldErrors: Record<string, string[]> = {};

  for (const [key, raw] of formData.entries()) {
    if (typeof raw !== "string") continue;
    const [kind, id] = key.split(":");
    if (!id || (kind !== "qty" && kind !== "rate")) continue;
    if (raw.trim() === "") continue;
    const value = Number(raw);
    if (!Number.isFinite(value) || value <= 0 || value > 100_000) {
      fieldErrors[key] = ["Enter a number greater than zero."];
      continue;
    }
    if (kind === "rate" && profile.role !== "admin") continue;
    const entry = updates.find((u) => u.id === id) ?? updates[updates.push({ id }) - 1];
    if (kind === "qty") entry.confirmed_quantity = value;
    else entry.applied_rate = value;
  }
  if (Object.keys(fieldErrors).length) {
    return fail("Please fix the highlighted quantities.", { fieldErrors, values: formValues(formData) });
  }
  if (!updates.length) return fail("Enter at least one quantity.");

  for (const u of updates) {
    const { id, ...change } = u;
    const { error } = await supabase.from("order_services").update(change).eq("id", id).eq("order_id", orderId);
    if (error) return fail(friendlyDbError(error), { values: formValues(formData) });
  }
  refresh();
  return done("Quantities saved. The final charge has been recalculated.");
}

// Admin: add a service to an existing order (before processing starts)
export async function addOrderLine(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireRole(["admin"]);
  const orderId = String(formData.get("orderId") ?? "");
  const serviceId = text(formData, "serviceId");
  const qty = text(formData, "estimatedQuantity");
  if (!serviceId) return fail("Choose a service.", { fieldErrors: { serviceId: ["Choose a service."] } });
  const supabase = await createClient();
  const { error } = await supabase.from("order_services").insert({
    order_id: orderId,
    service_id: serviceId,
    pricing_unit: "per_kg", // replaced by the trigger with the service's real unit and price
    estimated_quantity: qty ? Number(qty) : null,
  });
  if (error) return fail(friendlyDbError(error));
  refresh();
  return done("Service added to the order.");
}

export async function removeOrderLine(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireRole(["admin", "customer"]);
  const supabase = await createClient();
  const { error, count } = await supabase
    .from("order_services")
    .delete({ count: "exact" })
    .eq("id", String(formData.get("lineId") ?? ""));
  if (error) return fail(friendlyDbError(error));
  if (!count) return fail("This service can no longer be removed.");
  refresh();
  return done("Service removed from the order.");
}

// ---------------------------------------------------------------------------
// Intake (one record per bag) — history of corrections kept by trigger
// ---------------------------------------------------------------------------
export async function addIntake(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const profile = await requireRole(["staff", "admin"]);
  const parsed = intakeSchema.safeParse({
    orderId: formData.get("orderId"),
    bagLabel: formData.get("bagLabel"),
    weightKg: formData.get("weightKg"),
    itemCount: formData.get("itemCount") || 0,
    inspectionNotes: text(formData, "inspectionNotes"),
    damageNotes: text(formData, "damageNotes"),
  });
  if (!parsed.success) {
    return fail("Please fix the highlighted fields.", {
      fieldErrors: fieldErrorsFrom(parsed.error),
      values: formValues(formData),
    });
  }
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("laundry_intakes").insert({
    order_id: d.orderId,
    bag_label: d.bagLabel,
    weight_kg: d.weightKg,
    item_count: d.itemCount,
    inspection_notes: d.inspectionNotes ?? null,
    damage_notes: d.damageNotes ?? null,
    received_by: profile.id, // the trigger overwrites this with auth.uid() anyway
  });
  if (error) return fail(friendlyDbError(error), { values: formValues(formData) });
  refresh();
  return done(`Bag ${d.bagLabel} recorded.`);
}

export async function updateIntake(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireRole(["staff", "admin"]);
  const parsed = intakeSchema.safeParse({
    orderId: formData.get("orderId"),
    bagLabel: formData.get("bagLabel"),
    weightKg: formData.get("weightKg"),
    itemCount: formData.get("itemCount") || 0,
    inspectionNotes: text(formData, "inspectionNotes"),
    damageNotes: text(formData, "damageNotes"),
  });
  if (!parsed.success) {
    return fail("Please fix the highlighted fields.", {
      fieldErrors: fieldErrorsFrom(parsed.error),
      values: formValues(formData),
    });
  }
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase
    .from("laundry_intakes")
    .update({
      bag_label: d.bagLabel,
      weight_kg: d.weightKg,
      item_count: d.itemCount,
      inspection_notes: d.inspectionNotes ?? null,
      damage_notes: d.damageNotes ?? null,
    })
    .eq("id", String(formData.get("intakeId") ?? ""));
  if (error) return fail(friendlyDbError(error), { values: formValues(formData) });
  refresh();
  return done("Intake corrected. The previous values were kept in the history.");
}

export async function deleteIntake(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireRole(["admin"]);
  const supabase = await createClient();
  const { error, count } = await supabase
    .from("laundry_intakes")
    .delete({ count: "exact" })
    .eq("id", String(formData.get("intakeId") ?? ""));
  if (error) return fail(friendlyDbError(error));
  if (!count) return fail("Intake record not found.");
  refresh();
  return done("Intake record removed. A copy was kept in the history.");
}

// ---------------------------------------------------------------------------
// Assign / unassign staff (admin)
// ---------------------------------------------------------------------------
export async function assignStaff(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireRole(["admin"]);
  const parsed = assignmentSchema.safeParse({
    orderId: formData.get("orderId"),
    staffId: formData.get("staffId"),
    task: formData.get("task"),
    notes: text(formData, "notes"),
  });
  if (!parsed.success) return fail("Choose a staff member and a task.", { fieldErrors: fieldErrorsFrom(parsed.error) });
  const d = parsed.data;
  const supabase = await createClient();
  // Re-activate an earlier assignment for the same task instead of duplicating it.
  const { data: existing } = await supabase
    .from("order_assignments")
    .select("id")
    .eq("order_id", d.orderId)
    .eq("staff_id", d.staffId)
    .eq("task", d.task)
    .maybeSingle();
  const { error } = existing
    ? await supabase.from("order_assignments").update({ is_active: true, notes: d.notes ?? null }).eq("id", existing.id)
    : await supabase.from("order_assignments").insert({
        order_id: d.orderId,
        staff_id: d.staffId,
        task: d.task,
        notes: d.notes ?? null,
      });
  if (error) return fail(friendlyDbError(error));
  refresh();
  return done("Staff member assigned and notified.");
}

export async function endAssignment(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireRole(["admin"]);
  const supabase = await createClient();
  const { error } = await supabase
    .from("order_assignments")
    .update({ is_active: false })
    .eq("id", String(formData.get("assignmentId") ?? ""));
  if (error) return fail(friendlyDbError(error));
  refresh();
  return done("Assignment ended.");
}

// ---------------------------------------------------------------------------
// Processing steps and quality check (assigned staff or admin)
// ---------------------------------------------------------------------------
export async function recordProcessingStep(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireRole(["staff", "admin"]);
  const parsed = processingStepSchema.safeParse({
    orderId: formData.get("orderId"),
    stage: formData.get("stage"),
    notes: text(formData, "notes"),
  });
  if (!parsed.success) return fail("Choose a processing step.", { fieldErrors: fieldErrorsFrom(parsed.error) });
  const supabase = await createClient();
  const { error } = await supabase.from("order_processing_updates").insert({
    order_id: parsed.data.orderId,
    stage: parsed.data.stage,
    notes: parsed.data.notes ?? null,
  });
  if (error) return fail(friendlyDbError(error));
  refresh();
  return done("Processing step recorded. The customer's tracking page is updated.");
}

export async function submitQualityCheck(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireRole(["staff", "admin"]);
  const on = (k: string) => formData.get(k) === "on";
  const parsed = qualityCheckSchema.safeParse({
    orderId: formData.get("orderId"),
    isClean: on("isClean"),
    isDry: on("isDry"),
    isFolded: on("isFolded"),
    itemsChecked: on("itemsChecked"),
    isPackaged: on("isPackaged"),
    labelAttached: on("labelAttached"),
    issues: text(formData, "issues"),
    reprocess: formData.get("outcome") === "reprocess",
  });
  if (!parsed.success) return fail("Invalid checklist.");
  const d = parsed.data;
  const passed = d.isClean && d.isDry && d.isFolded && d.itemsChecked && d.isPackaged && d.labelAttached;
  if (!passed && !d.issues) {
    return fail("Describe the issue for any unchecked item.", {
      fieldErrors: { issues: ["Describe what is wrong."] },
      values: formValues(formData),
    });
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("complete_quality_check", {
    p_order_id: d.orderId,
    p_is_clean: d.isClean,
    p_is_dry: d.isDry,
    p_is_folded: d.isFolded,
    p_items_checked: d.itemsChecked,
    p_is_packaged: d.isPackaged,
    p_label_attached: d.labelAttached,
    p_issues: d.issues,
    p_reprocess: d.reprocess,
  });
  if (error) return fail(friendlyDbError(error), { values: formValues(formData) });
  refresh();
  return done(
    passed
      ? "Quality check passed. The order is ready and the customer was notified."
      : d.reprocess
        ? "Issue recorded. The order was returned to processing."
        : "Issue recorded. The order stays in quality check.",
  );
}

// ---------------------------------------------------------------------------
// Admin: permanently delete a CANCELLED order with no payments (CRUD delete)
// ---------------------------------------------------------------------------
export async function deleteCancelledOrder(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireRole(["admin"]);
  const supabase = await createClient();
  const { error, count } = await supabase
    .from("orders")
    .delete({ count: "exact" })
    .eq("id", String(formData.get("orderId") ?? ""))
    .eq("status", "cancelled");
  if (error) return fail(friendlyDbError(error));
  if (!count) return fail("Only cancelled orders can be deleted.");
  refresh();
  redirect("/admin/orders?deleted=1");
}

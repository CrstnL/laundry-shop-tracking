"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { done, fail, formValues, friendlyDbError, text } from "@/lib/actions/helpers";
import { fieldErrorsFrom, serviceSchema } from "@/lib/validation";
import type { ActionResult } from "@/types";

/*
 * Service catalogue CRUD (admin only — enforced again by RLS).
 * Changing a price NEVER changes old orders: each order line keeps a copy of
 * the rate that applied when it was ordered (order_services.applied_rate).
 */

function parseService(formData: FormData) {
  return serviceSchema.safeParse({
    name: formData.get("name"),
    description: text(formData, "description"),
    category: formData.get("category"),
    pricingUnit: formData.get("pricingUnit"),
    rate: text(formData, "rate"),
    minimumCharge: formData.get("minimumCharge") || 0,
    turnaroundHours: formData.get("turnaroundHours"),
    icon: formData.get("icon") || "shirt",
    isActive: formData.get("isActive") === "on",
  });
}

function toRow(d: NonNullable<ReturnType<typeof parseService>["data"]>) {
  return {
    name: d.name,
    description: d.description ?? null,
    category: d.category,
    pricing_unit: d.pricingUnit,
    rate: d.pricingUnit === "quotation" ? (d.rate ?? null) : d.rate!,
    minimum_charge: d.minimumCharge,
    turnaround_hours: d.turnaroundHours,
    icon: d.icon,
    is_active: d.isActive,
  };
}

export async function createService(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireRole(["admin"]);
  const parsed = parseService(formData);
  if (!parsed.success) {
    return fail("Please fix the highlighted fields.", {
      fieldErrors: fieldErrorsFrom(parsed.error),
      values: formValues(formData),
    });
  }
  const supabase = await createClient();
  const { error } = await supabase.from("services").insert(toRow(parsed.data));
  if (error) return fail(friendlyDbError(error), { values: formValues(formData) });
  revalidatePath("/", "layout");
  return done(`Service "${parsed.data.name}" created.`);
}

export async function updateService(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireRole(["admin"]);
  const parsed = parseService(formData);
  if (!parsed.success) {
    return fail("Please fix the highlighted fields.", {
      fieldErrors: fieldErrorsFrom(parsed.error),
      values: formValues(formData),
    });
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("services")
    .update(toRow(parsed.data))
    .eq("id", String(formData.get("serviceId") ?? ""));
  if (error) return fail(friendlyDbError(error), { values: formValues(formData) });
  revalidatePath("/", "layout");
  return done("Service saved. Existing orders keep their original prices.");
}

export async function setServiceActive(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireRole(["admin"]);
  const active = formData.get("active") === "true";
  const supabase = await createClient();
  const { error } = await supabase
    .from("services")
    .update({ is_active: active })
    .eq("id", String(formData.get("serviceId") ?? ""));
  if (error) return fail(friendlyDbError(error));
  revalidatePath("/", "layout");
  return done(active ? "Service is available again." : "Service deactivated. It is hidden from customers.");
}

export async function deleteService(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireRole(["admin"]);
  const supabase = await createClient();
  const { error } = await supabase.from("services").delete().eq("id", String(formData.get("serviceId") ?? ""));
  if (error?.code === "23503") {
    return fail("This service is part of existing orders, so it cannot be deleted. Deactivate it instead.");
  }
  if (error) return fail(friendlyDbError(error));
  revalidatePath("/", "layout");
  return done("Service deleted.");
}

"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { done, fail, formValues, friendlyDbError, text } from "@/lib/actions/helpers";
import { fieldErrorsFrom, hoursRowSchema, settingsSchema } from "@/lib/validation";
import type { ActionResult } from "@/types";

export async function updateShopSettings(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireRole(["admin"]);
  const on = (k: string) => formData.get(k) === "on";
  const parsed = settingsSchema.safeParse({
    shopName: formData.get("shopName"),
    tagline: text(formData, "tagline"),
    aboutText: text(formData, "aboutText"),
    contactPhone: text(formData, "contactPhone"),
    contactEmail: text(formData, "contactEmail"),
    address: text(formData, "address"),
    facebookUrl: text(formData, "facebookUrl"),
    instagramUrl: text(formData, "instagramUrl"),
    logoUrl: text(formData, "logoUrl"),
    contactIsSample: on("contactIsSample"),
    pickupEnabled: on("pickupEnabled"),
    deliveryEnabled: on("deliveryEnabled"),
    deliveryFee: formData.get("deliveryFee") || 0,
    minLeadHours: formData.get("minLeadHours"),
    bookingDaysAhead: formData.get("bookingDaysAhead"),
    slotMinutes: formData.get("slotMinutes"),
    maxOrdersPerSlot: formData.get("maxOrdersPerSlot"),
    notifyProcessingUpdates: on("notifyProcessingUpdates"),
    notifyPaymentUpdates: on("notifyPaymentUpdates"),
  });
  if (!parsed.success) {
    return fail("Please fix the highlighted fields.", {
      fieldErrors: fieldErrorsFrom(parsed.error),
      values: formValues(formData),
    });
  }
  const d = parsed.data;
  const supabase = await createClient();
  const { error, count } = await supabase
    .from("shop_settings")
    .update(
      {
        shop_name: d.shopName,
        tagline: d.tagline ?? null,
        about_text: d.aboutText ?? null,
        contact_phone: d.contactPhone ?? null,
        contact_email: d.contactEmail ?? null,
        address: d.address ?? null,
        facebook_url: d.facebookUrl ?? null,
        instagram_url: d.instagramUrl ?? null,
        logo_url: d.logoUrl ?? null,
        contact_is_sample: d.contactIsSample,
        pickup_enabled: d.pickupEnabled,
        delivery_enabled: d.deliveryEnabled,
        delivery_fee: d.deliveryFee,
        min_lead_hours: d.minLeadHours,
        booking_days_ahead: d.bookingDaysAhead,
        slot_minutes: d.slotMinutes,
        max_orders_per_slot: d.maxOrdersPerSlot,
        notify_processing_updates: d.notifyProcessingUpdates,
        notify_payment_updates: d.notifyPaymentUpdates,
      },
      { count: "exact" },
    )
    .eq("id", true);
  if (error) return fail(friendlyDbError(error), { values: formValues(formData) });
  if (!count) return fail("You are not allowed to change the settings.");
  revalidatePath("/", "layout");
  return done("Settings saved.");
}

export async function updateOperatingHours(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireRole(["admin"]);
  const rows = [];
  const fieldErrors: Record<string, string[]> = {};
  for (let day = 0; day < 7; day++) {
    const parsed = hoursRowSchema.safeParse({
      day,
      isClosed: formData.get(`closed:${day}`) === "on",
      opensAt: text(formData, `opens:${day}`),
      closesAt: text(formData, `closes:${day}`),
    });
    if (!parsed.success) {
      fieldErrors[`closes:${day}`] = [parsed.error.issues[0]?.message ?? "Check this day."];
      continue;
    }
    const r = parsed.data;
    rows.push({
      day_of_week: r.day,
      is_closed: r.isClosed,
      opens_at: r.isClosed ? null : r.opensAt!,
      closes_at: r.isClosed ? null : r.closesAt!,
    });
  }
  if (Object.keys(fieldErrors).length) {
    return fail("Please fix the highlighted days.", { fieldErrors, values: formValues(formData) });
  }
  const supabase = await createClient();
  const { error } = await supabase.from("operating_hours").upsert(rows);
  if (error) return fail(friendlyDbError(error), { values: formValues(formData) });
  revalidatePath("/", "layout");
  return done("Opening hours saved.");
}

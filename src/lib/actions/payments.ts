"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { done, fail, formValues, friendlyDbError, text } from "@/lib/actions/helpers";
import { fieldErrorsFrom, paymentSchema, refundSchema } from "@/lib/validation";
import { formatPeso } from "@/lib/utils";
import type { ActionResult } from "@/types";

/*
 * Payments are recorded by the administrator (cashier). No online gateway is
 * connected, so the system never "simulates" a successful transaction:
 * - cash counted at the counter is saved as VERIFIED;
 * - a GCash / Maya / bank reference can be saved as PENDING and verified
 *   after the admin checks the statement.
 * The payments trigger blocks over-payments and over-refunds.
 */

export async function recordPayment(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireRole(["admin"]);
  const parsed = paymentSchema.safeParse({
    orderId: formData.get("orderId"),
    amount: formData.get("amount"),
    method: formData.get("method"),
    referenceNo: text(formData, "referenceNo"),
    notes: text(formData, "notes"),
    verifyNow: formData.get("verifyNow") === "on",
  });
  if (!parsed.success) {
    return fail("Please fix the highlighted fields.", {
      fieldErrors: fieldErrorsFrom(parsed.error),
      values: formValues(formData),
    });
  }
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("payments").insert({
    order_id: d.orderId,
    amount: d.amount,
    method: d.method,
    reference_no: d.referenceNo ?? null,
    notes: d.notes ?? null,
    status: d.method === "cash" || d.verifyNow ? "verified" : "pending",
  });
  if (error) return fail(friendlyDbError(error), { values: formValues(formData) });
  revalidatePath("/", "layout");
  return done(
    d.method === "cash" || d.verifyNow
      ? `Payment of ${formatPeso(d.amount)} recorded.`
      : `Payment of ${formatPeso(d.amount)} saved as pending verification.`,
  );
}

export async function setPaymentVerification(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireRole(["admin"]);
  const decision = formData.get("decision") === "verified" ? "verified" : "rejected";
  const supabase = await createClient();
  const { error, count } = await supabase
    .from("payments")
    .update({ status: decision, notes: text(formData, "reason") }, { count: "exact" })
    .eq("id", String(formData.get("paymentId") ?? ""))
    .eq("status", "pending");
  if (error) return fail(friendlyDbError(error));
  if (!count) return fail("This payment was already processed.");
  revalidatePath("/", "layout");
  return done(decision === "verified" ? "Payment verified." : "Payment rejected.");
}

export async function recordRefund(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireRole(["admin"]);
  const parsed = refundSchema.safeParse({
    orderId: formData.get("orderId"),
    amount: formData.get("amount"),
    method: formData.get("method"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) {
    return fail("Please fix the highlighted fields.", {
      fieldErrors: fieldErrorsFrom(parsed.error),
      values: formValues(formData),
    });
  }
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("payments").insert({
    order_id: d.orderId,
    payment_type: "refund",
    amount: d.amount,
    method: d.method,
    notes: d.reason,
    status: "verified",
  });
  if (error) return fail(friendlyDbError(error), { values: formValues(formData) });
  revalidatePath("/", "layout");
  return done(`Refund of ${formatPeso(d.amount)} recorded.`);
}

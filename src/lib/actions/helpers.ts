import "server-only";

import type { PostgrestError } from "@supabase/supabase-js";
import type { ActionResult } from "@/types";

/**
 * Turns a database error into a message a user can act on.
 * Business-rule errors raised by our triggers are already written for people
 * (e.g. "Order LND-… still has an unpaid balance of 120.00"), so they are shown
 * as they are; low-level errors get a generic text.
 */
export function friendlyDbError(error: PostgrestError | null | undefined): string {
  if (!error) return "Something went wrong. Please try again.";
  if (error.code === "42501" && /permission denied|row-level security/i.test(error.message)) {
    return "You are not allowed to do that.";
  }
  if (error.code === "23505") return "That record already exists (duplicate value).";
  if (error.code === "23503") return "This record is still used elsewhere, so it cannot be removed.";
  if (error.code === "23514") return "Some values are not allowed. Please check the form.";
  if (error.code === "P0001" || error.code === "42501") return error.message;
  return "Something went wrong while saving. Please try again.";
}

export function fail(message: string, extra?: Partial<ActionResult>): ActionResult {
  return { ok: false, message, ...extra };
}

export function done(message: string, extra?: Partial<ActionResult>): ActionResult {
  return { ok: true, message, ...extra };
}

/** Reads a trimmed text field; empty strings become undefined. */
export function text(formData: FormData, key: string) {
  const v = formData.get(key);
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  return t === "" ? undefined : t;
}

/** Collects every non-file field (for refilling a form after a validation error). */
export function formValues(formData: FormData, omit: string[] = []) {
  const values: Record<string, string> = {};
  for (const [k, v] of formData.entries()) {
    if (typeof v === "string" && !omit.includes(k) && !k.startsWith("$")) values[k] = v;
  }
  return values;
}

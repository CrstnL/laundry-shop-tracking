"use server";

import { revalidatePath } from "next/cache";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getSiteUrl, getSupabaseEnv } from "@/lib/supabase/env";
import { done, fail, formValues, friendlyDbError } from "@/lib/actions/helpers";
import { adminProfileSchema, createAccountSchema, fieldErrorsFrom } from "@/lib/validation";
import { DASHBOARD_PATH, ROLE_LABELS, isUserRole } from "@/lib/roles";
import type { ActionResult } from "@/types";

/*
 * User management (admin only).
 * Roles and account status can only be changed by an administrator; the
 * profiles_before_update trigger rejects anyone else, and an admin cannot
 * change their own role or deactivate themselves.
 */

export async function updateUserProfile(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireRole(["admin"]);
  const parsed = adminProfileSchema.safeParse({
    userId: formData.get("userId"),
    fullName: formData.get("fullName"),
    phone: formData.get("phone") ?? "",
    address: formData.get("address") ?? "",
  });
  if (!parsed.success) {
    return fail("Please fix the highlighted fields.", {
      fieldErrors: fieldErrorsFrom(parsed.error),
      values: formValues(formData),
    });
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.fullName, phone: parsed.data.phone, address: parsed.data.address })
    .eq("id", parsed.data.userId);
  if (error) return fail(friendlyDbError(error), { values: formValues(formData) });
  revalidatePath("/", "layout");
  return done("Details saved.");
}

export async function setUserRole(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const me = await requireRole(["admin"]);
  const role = formData.get("role");
  if (!isUserRole(role)) return fail("Choose a valid role.");
  if (formData.get("userId") === me.id) return fail("You cannot change your own role. Ask another administrator.");
  const supabase = await createClient();
  const { error, count } = await supabase
    .from("profiles")
    .update({ role }, { count: "exact" })
    .eq("id", String(formData.get("userId") ?? ""));
  if (error) return fail(friendlyDbError(error));
  if (!count) return fail("User not found.");
  revalidatePath("/", "layout");
  return done(`Role changed to ${ROLE_LABELS[role]}.`);
}

export async function setUserActive(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const me = await requireRole(["admin"]);
  const active = formData.get("active") === "true";
  if (!active && formData.get("userId") === me.id) return fail("You cannot deactivate your own account.");
  const supabase = await createClient();
  const { error, count } = await supabase
    .from("profiles")
    .update({ is_active: active }, { count: "exact" })
    .eq("id", String(formData.get("userId") ?? ""));
  if (error) return fail(friendlyDbError(error));
  if (!count) return fail("User not found.");
  revalidatePath("/", "layout");
  return done(active ? "Account activated." : "Account deactivated. The user can no longer sign in to the app.");
}

/**
 * Create an administrator (or walk-in customer) account WITHOUT any secret key:
 * 1. A separate, session-less Supabase client calls the normal sign-up with
 *    the password the admin chose. The new user gets a confirmation e-mail.
 * 2. The sign-up trigger creates the profile as 'customer' (as for everyone).
 * 3. The admin's own session then changes the role — allowed only because
 *    the caller is an admin (RLS + trigger).
 */
export async function createAccount(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireRole(["admin"]);
  const parsed = createAccountSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    phone: formData.get("phone") ?? "",
    role: formData.get("role"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return fail("Please fix the highlighted fields.", {
      fieldErrors: fieldErrorsFrom(parsed.error),
      values: formValues(formData, ["password"]),
    });
  }
  const d = parsed.data;
  const { url, key } = getSupabaseEnv();
  const signupClient = createPlainClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await signupClient.auth.signUp({
    email: d.email,
    password: d.password,
    options: {
      data: { full_name: d.fullName, phone: d.phone ?? "" },
      emailRedirectTo: `${getSiteUrl()}/auth/confirm?next=${DASHBOARD_PATH[d.role]}`,
    },
  });
  // Supabase returns a user with no identities when the e-mail is already registered.
  if (error || !data.user || data.user.identities?.length === 0) {
    return fail(
      error?.message?.includes("rate limit")
        ? "Too many sign-up e-mails were sent. Please wait a few minutes and try again."
        : "This e-mail is already registered or could not be used. To give an existing user a new role, change it in the user list.",
      { values: formValues(formData, ["password"]) },
    );
  }

  if (d.role !== "customer") {
    const supabase = await createClient();
    const { error: roleError } = await supabase.from("profiles").update({ role: d.role }).eq("id", data.user.id);
    if (roleError) return fail(`Account created, but the role could not be set: ${friendlyDbError(roleError)}`);
  }
  revalidatePath("/", "layout");
  return done(
    `${ROLE_LABELS[d.role]} account created for ${d.email}.` +
      (data.session ? "" : " They must confirm the e-mail we sent before signing in."),
  );
}

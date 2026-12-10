"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { fieldErrorsFrom, profileUpdateSchema, resetPasswordSchema } from "@/lib/validation";
import type { ActionResult } from "@/types";

/**
 * Update the logged-in user's own profile.
 * Only full_name, phone and address are sent. Even if someone crafted a request
 * that included "role", the profiles_before_update trigger would reject it.
 */
export async function updateProfile(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false, message: "Your session has expired. Please sign in again." };

  const parsed = profileUpdateSchema.safeParse({
    fullName: formData.get("fullName"),
    phone: formData.get("phone") ?? "",
    address: formData.get("address") ?? "",
  });
  if (!parsed.success) {
    return { ok: false, message: "Please fix the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.fullName,
      phone: parsed.data.phone,
      address: parsed.data.address,
    })
    .eq("id", profile.id);

  if (error) return { ok: false, message: "We could not save your profile. Please try again." };

  revalidatePath("/", "layout");
  return { ok: true, message: "Profile saved." };
}

/**
 * Change password securely:
 * 1. Re-check the CURRENT password with a separate, session-less client
 *    (so a stolen, already-open session alone cannot change it).
 * 2. Save the new password through the user's own session.
 */
export async function changePassword(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false, message: "Your session has expired. Please sign in again." };

  const parsed = resetPasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  const current = String(formData.get("currentPassword") ?? "");
  if (!current) {
    return { ok: false, message: "Enter your current password.", fieldErrors: { currentPassword: ["Required."] } };
  }
  if (!parsed.success) {
    return { ok: false, message: "Please fix the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  }
  if (parsed.data.password === current) {
    return { ok: false, message: "Choose a password different from the current one.", fieldErrors: { password: ["Use a new password."] } };
  }

  const { url, key } = getSupabaseEnv();
  const checker = createPlainClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: checkError } = await checker.auth.signInWithPassword({ email: profile.email, password: current });
  if (checkError) {
    return { ok: false, message: "Your current password is incorrect.", fieldErrors: { currentPassword: ["Incorrect password."] } };
  }
  // "local" ends only this temporary check session. The default ("global")
  // would end every session of the user, including the one making this change.
  await checker.auth.signOut({ scope: "local" });

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { ok: false, message: "We could not change your password. Please try again." };
  return { ok: true, message: "Password changed." };
}

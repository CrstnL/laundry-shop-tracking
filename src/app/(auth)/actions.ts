"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSiteUrl } from "@/lib/supabase/env";
import { dashboardPathFor, isUserRole, safeNextPath } from "@/lib/roles";
import {
  fieldErrorsFrom,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "@/lib/validation";
import type { ActionResult } from "@/types";

/** Echo back what the user typed (never passwords) so React can refill the form. */
function keep(formData: FormData, ...names: string[]) {
  return Object.fromEntries(names.map((n) => [n, formData.get(n)?.toString() ?? ""]));
}

/**
 * Server Actions for authentication. They run on the server only, so input is
 * validated again here no matter what the browser sends.
 */

// ---------------------------------------------------------------- LOGIN
export async function login(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please fix the highlighted fields.",
      fieldErrors: fieldErrorsFrom(parsed.error),
      values: keep(formData, "email"),
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error || !data.user) {
    // Same message for "wrong password" and "no such user" so attackers cannot
    // discover which emails are registered.
    if (error?.code === "email_not_confirmed") {
      return {
        ok: false,
        message: "Please confirm your email first. Check your inbox for the link.",
        values: keep(formData, "email"),
      };
    }
    return { ok: false, message: "Incorrect email or password.", values: keep(formData, "email") };
  }

  // The role is read from the database (profiles), never from the browser.
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", data.user.id)
    .single();

  if (!profile || !profile.is_active || !isUserRole(profile.role)) {
    await supabase.auth.signOut({ scope: "local" });
    return { ok: false, message: "This account is deactivated. Please contact the shop." };
  }

  const next = safeNextPath(formData.get("next")?.toString());
  const home = dashboardPathFor(profile.role);
  // Only follow ?next= if it points inside the user's own area.
  redirect(next && next.startsWith(home) ? next : home);
}

// ---------------------------------------------------------------- REGISTER
export async function register(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const parsed = registerSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please fix the highlighted fields.",
      fieldErrors: fieldErrorsFrom(parsed.error),
      values: keep(formData, "fullName", "email", "phone"),
    };
  }

  const { fullName, email, phone, password } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // Stored in auth.users.raw_user_meta_data and copied into public.profiles
      // by the handle_new_user() trigger. A "role" here would be ignored.
      data: { full_name: fullName, phone },
      emailRedirectTo: `${getSiteUrl()}/auth/confirm?next=/customer`,
    },
  });

  if (error) {
    const values = keep(formData, "fullName", "email", "phone");
    if (error.code === "weak_password") {
      return { ok: false, message: "That password is too weak. Try a longer one.", values };
    }
    if (error.code === "over_email_send_rate_limit") {
      return { ok: false, message: "Too many sign-up emails were sent. Please try again in a few minutes.", values };
    }
    return { ok: false, message: "We could not create your account. Please try again.", values };
  }

  // If email confirmation is turned OFF in Supabase, the user is logged in immediately.
  if (data.session) redirect("/customer");

  return {
    ok: true,
    message: `Almost done! We sent a confirmation link to ${email}. Open it to activate your account.`,
  };
}

// ---------------------------------------------------------------- FORGOT PASSWORD
export async function requestPasswordReset(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const parsed = forgotPasswordSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) {
    return {
      ok: false,
      message: "Enter a valid email address.",
      fieldErrors: fieldErrorsFrom(parsed.error),
      values: keep(formData, "email"),
    };
  }

  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${getSiteUrl()}/auth/confirm?next=/reset-password`,
  });

  // Always the same answer, whether or not the email exists (prevents account discovery).
  return {
    ok: true,
    message: "If an account exists for that email, a password reset link is on its way.",
  };
}

// ---------------------------------------------------------------- RESET PASSWORD
export async function resetPassword(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const parsed = resetPasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Please fix the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, message: "Your reset link has expired. Please request a new one." };
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return {
      ok: false,
      message:
        error.code === "same_password"
          ? "Choose a password different from your old one."
          : "We could not update your password. Please request a new link.",
    };
  }

  redirect("/dashboard?message=password-updated");
}

// ---------------------------------------------------------------- LOGOUT
export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login?message=logged-out");
}

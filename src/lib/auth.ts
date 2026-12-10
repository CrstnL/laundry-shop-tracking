import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { dashboardPathFor, isUserRole } from "@/lib/roles";
import type { Profile, UserRole } from "@/types";

/**
 * Returns the logged-in user's profile, or null when logged out.
 *
 * - supabase.auth.getUser() asks the Supabase Auth server to validate the
 *   session, so a forged cookie cannot pass.
 * - The role comes from public.profiles (protected by RLS + trigger),
 *   NOT from user metadata that the user could edit.
 * - cache() de-duplicates the lookup within one request (layout + page).
 */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (!profile || !isUserRole(profile.role)) return null;
  return { ...profile, role: profile.role };
});

/**
 * Server-side guard for private layouts/pages and Server Actions.
 *   const profile = await requireRole(["admin"]);
 * - Not logged in            → /auth/signout → /login
 * - Account deactivated      → /login?error=inactive
 * - Logged in, wrong role    → that user's own dashboard
 */
export async function requireRole(allowed: readonly UserRole[]): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/auth/signout"); // clears a stale cookie, then /login
  if (!profile.is_active) redirect("/auth/inactive"); // signs out, then shows a message
  if (!allowed.includes(profile.role)) redirect(dashboardPathFor(profile.role));
  return profile;
}

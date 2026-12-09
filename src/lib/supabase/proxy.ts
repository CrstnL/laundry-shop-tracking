import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database";
import { getSupabaseEnv } from "./env";

/** Pages that require a logged-in user (role is checked again in each layout). */
const PROTECTED_PREFIXES = ["/customer", "/staff", "/admin", "/account", "/notifications", "/print"];

/** Auth pages a logged-in user does not need to see again. */
const GUEST_ONLY = ["/login", "/register", "/forgot-password"];

/**
 * Runs before every matched request (called from src/proxy.ts):
 *  1. Refreshes the Supabase session and writes the updated cookies.
 *  2. Optimistic redirect: logged-out visitors cannot open private pages.
 * This is a convenience layer only. The real authorization happens in the
 * dashboard layouts (requireRole) and, above all, in the database (RLS).
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, key } = getSupabaseEnv();

  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // IMPORTANT: getClaims() validates the JWT; do not put code between
  // createServerClient and this call (Supabase SSR guidance).
  const { data } = await supabase.auth.getClaims();
  const isLoggedIn = Boolean(data?.claims?.sub);

  const path = request.nextUrl.pathname;

  if (!isLoggedIn && PROTECTED_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`))) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = `?next=${encodeURIComponent(path)}`;
    return NextResponse.redirect(loginUrl);
  }

  if (isLoggedIn && GUEST_ONLY.includes(path)) {
    const dashboardUrl = request.nextUrl.clone();
    dashboardUrl.pathname = "/dashboard"; // resolves to the right role dashboard
    dashboardUrl.search = "";
    return NextResponse.redirect(dashboardUrl);
  }

  return response;
}

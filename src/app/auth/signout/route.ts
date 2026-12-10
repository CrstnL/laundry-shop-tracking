import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/roles";

/**
 * Clears a stale login and sends the visitor to the login page.
 *
 * The proxy only checks that the session cookie holds a well-formed, signed
 * token. If the session behind it was ended on the server (signed out on
 * another device, password changed, session expired), the pages see no user
 * while the proxy still sees one, and /login and /dashboard would bounce the
 * visitor between each other forever. Removing the cookies here breaks that loop.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  // "local" ends only this browser's session; errors (session already gone) are fine.
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);

  const next = safeNextPath(request.nextUrl.searchParams.get("next"));
  const loginUrl = new URL("/login", request.url);
  if (next) loginUrl.searchParams.set("next", next);

  const response = NextResponse.redirect(loginUrl);
  // Belt and braces: drop every Supabase auth cookie, including chunked ones.
  for (const cookie of request.cookies.getAll()) {
    if (cookie.name.startsWith("sb-")) response.cookies.delete(cookie.name);
  }
  return response;
}

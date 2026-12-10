import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth";
import { dashboardPathFor } from "@/lib/roles";

/**
 * /dashboard is a "router" page: it reads the role from the database on the
 * server and sends the user to the correct dashboard.
 */
export default async function DashboardRedirect({
  searchParams,
}: {
  searchParams: Promise<{ message?: string }>;
}) {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/auth/signout"); // clears a stale cookie, then /login
  if (!profile.is_active) redirect("/auth/inactive");

  const { message } = await searchParams;
  const target = dashboardPathFor(profile.role);
  redirect(message ? `${target}?message=${encodeURIComponent(message)}` : target);
}

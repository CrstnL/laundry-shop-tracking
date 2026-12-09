import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireRole } from "@/lib/auth";

/**
 * Every page under /customer is protected HERE, on the server, before anything renders.
 * Users with another role are redirected to their own dashboard.
 */
export default async function CustomerLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireRole(["customer"]);
  return <DashboardShell profile={profile}>{children}</DashboardShell>;
}

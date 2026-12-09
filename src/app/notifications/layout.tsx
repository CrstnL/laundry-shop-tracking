import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireRole } from "@/lib/auth";

export default async function NotificationsLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireRole(["customer", "staff", "admin"]);
  return <DashboardShell profile={profile}>{children}</DashboardShell>;
}

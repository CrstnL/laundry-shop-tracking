import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireRole } from "@/lib/auth";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireRole(["customer", "admin"]);
  return <DashboardShell profile={profile}>{children}</DashboardShell>;
}

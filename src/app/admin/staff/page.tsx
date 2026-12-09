import type { Metadata } from "next";
import Link from "next/link";
import { UserCog } from "lucide-react";
import { EditProfileButton, NewAccountButton } from "@/components/admin/forms";
import { ConfirmAction } from "@/components/common/confirm-action";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { setUserActive, setUserRole } from "@/lib/actions/users";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ROLE_LABELS } from "@/lib/roles";
import type { AdminDashboardSummary, UserRole } from "@/types";

export const metadata: Metadata = { title: "Staff" };

/**
 * Staff and administrator accounts. Role changes go through RLS and a
 * database trigger that only lets an admin change OTHER people's roles.
 */
export default async function AdminStaffPage() {
  const me = await requireRole(["admin"]);
  const supabase = await createClient();
  const [{ data: people, error }, summary] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, email, phone, address, role, is_active")
      .in("role", ["staff", "admin"])
      .order("role", { ascending: false })
      .order("full_name"),
    supabase.rpc("get_admin_dashboard_summary"),
  ]);
  const workload = (summary.data as unknown as AdminDashboardSummary | null)?.staff_workload ?? [];

  return (
    <>
      <PageHeader
        title="Staff"
        description="Create accounts, change roles, deactivate access and see who is handling how many orders."
        actions={<NewAccountButton role="staff" label="Add staff" />}
      />
      {error ? (
        <EmptyState title="Could not load staff" description="Please refresh the page." />
      ) : !people?.length ? (
        <EmptyState icon={UserCog} title="No staff accounts yet" description="Add your first staff member." />
      ) : (
        <Card className="divide-y p-0">
          {people.map((p) => {
            const isMe = p.id === me.id;
            const load = workload.find((w) => w.id === p.id)?.active_orders ?? 0;
            const otherRole: UserRole = p.role === "admin" ? "staff" : "admin";
            return (
              <div key={p.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    {p.full_name}
                    <Badge variant={p.role === "admin" ? "default" : "secondary"}>{ROLE_LABELS[p.role as UserRole]}</Badge>
                    {!p.is_active && <Badge variant="outline">Deactivated</Badge>}
                    {isMe && <span className="text-muted-foreground text-xs font-normal">(you)</span>}
                  </p>
                  <p className="text-muted-foreground truncate text-sm">
                    {p.email}
                    {p.phone ? ` · ${p.phone}` : ""}
                  </p>
                </div>
                {p.role === "staff" && (
                  <Link href={`/admin/orders?staff=${p.id}&status=active`} className="text-sm hover:underline">
                    <span className="font-semibold">{load}</span> active order(s)
                  </Link>
                )}
                <div className="flex flex-wrap gap-2">
                  <EditProfileButton user={p} />
                  {!isMe && (
                    <>
                      <ConfirmAction
                        action={setUserRole}
                        hidden={{ userId: p.id, role: otherRole }}
                        title={`Make ${p.full_name} ${ROLE_LABELS[otherRole].toLowerCase()}?`}
                        description={
                          otherRole === "admin"
                            ? "Administrators can see all data, change prices, record payments and manage accounts."
                            : "They will lose administrator access and only see orders assigned to them."
                        }
                        confirmLabel="Change role"
                        trigger={
                          <Button size="sm" variant="outline">
                            Make {ROLE_LABELS[otherRole].toLowerCase()}
                          </Button>
                        }
                      />
                      <ConfirmAction
                        action={setUserActive}
                        hidden={{ userId: p.id, active: String(!p.is_active) }}
                        destructive={p.is_active}
                        title={p.is_active ? `Deactivate ${p.full_name}?` : `Reactivate ${p.full_name}?`}
                        description={
                          p.is_active
                            ? "They can no longer use the app. Their past work stays in the records. Reassign their active orders."
                            : "They can sign in again."
                        }
                        confirmLabel={p.is_active ? "Deactivate" : "Reactivate"}
                        trigger={
                          <Button size="sm" variant="ghost" className={p.is_active ? "text-destructive" : ""}>
                            {p.is_active ? "Deactivate" : "Reactivate"}
                          </Button>
                        }
                      />
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </Card>
      )}
    </>
  );
}

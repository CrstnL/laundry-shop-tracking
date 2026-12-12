import type { Metadata } from "next";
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

export const metadata: Metadata = { title: "Administrators" };

/**
 * Administrator accounts. The system has two roles only (customer and admin).
 * Role changes go through RLS and a database trigger that only lets an admin
 * change OTHER people's roles, so nobody can lock themselves out.
 */
export default async function AdminAccountsPage() {
  const me = await requireRole(["admin"]);
  const supabase = await createClient();
  const { data: people, error } = await supabase
    .from("profiles")
    .select("id, full_name, email, phone, address, role, is_active")
    .eq("role", "admin")
    .order("full_name");

  return (
    <>
      <PageHeader
        title="Administrators"
        description="People who run the shop. Administrators handle every order step, payments, prices, customers and reports."
        actions={<NewAccountButton role="admin" label="Add administrator" />}
      />
      {error ? (
        <EmptyState title="Could not load administrators" description="Please refresh the page." />
      ) : !people?.length ? (
        <EmptyState icon={UserCog} title="No administrators" description="Add an administrator account." />
      ) : (
        <Card className="divide-y p-0">
          {people.map((p) => {
            const isMe = p.id === me.id;
            return (
              <div key={p.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    {p.full_name}
                    {!p.is_active && <Badge variant="outline">Deactivated</Badge>}
                    {isMe && <span className="text-muted-foreground text-xs font-normal">(you)</span>}
                  </p>
                  <p className="text-muted-foreground truncate text-sm">
                    {p.email}
                    {p.phone ? ` · ${p.phone}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <EditProfileButton user={p} />
                  {!isMe && (
                    <>
                      <ConfirmAction
                        action={setUserRole}
                        hidden={{ userId: p.id, role: "customer" }}
                        title={`Remove administrator access for ${p.full_name}?`}
                        description="Their account becomes a customer account. They keep their own orders but lose access to the shop's data."
                        confirmLabel="Remove access"
                        trigger={
                          <Button size="sm" variant="outline">
                            Make customer
                          </Button>
                        }
                      />
                      <ConfirmAction
                        action={setUserActive}
                        hidden={{ userId: p.id, active: String(!p.is_active) }}
                        destructive={p.is_active}
                        title={p.is_active ? `Deactivate ${p.full_name}?` : `Reactivate ${p.full_name}?`}
                        description={
                          p.is_active ? "They can no longer sign in. Their past work stays in the records." : "They can sign in again."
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

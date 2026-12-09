import type { Metadata } from "next";
import Link from "next/link";
import { Bell, BellRing, CheckCheck, CreditCard, Package, Trash2, UserCheck, WashingMachine } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { InlineAction } from "@/components/common/inline-action";
import { Pagination } from "@/components/common/pagination";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { deleteNotification, markAllNotificationsRead, markNotificationRead } from "@/lib/actions/notifications";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { cn, formatDateTime } from "@/lib/utils";
import type { UserRole } from "@/types";

export const metadata: Metadata = { title: "Notifications" };

const PAGE_SIZE = 15;
const ICONS = {
  order: Package,
  status: BellRing,
  processing: WashingMachine,
  payment: CreditCard,
  assignment: UserCheck,
  general: Bell,
} as const;

const ORDER_PATH: Record<UserRole, string> = {
  customer: "/customer/orders/",
  staff: "/staff/orders/",
  admin: "/admin/orders/",
};

/**
 * Notifications are rows written by database triggers when something really
 * happens (status change, payment, assignment …). RLS only returns the
 * signed-in user's own rows. They appear inside the app only; no SMS or email
 * is sent.
 */
export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const profile = await requireRole(["customer", "staff", "admin"]);
  const sp = await searchParams;
  const show = sp.show === "unread" ? "unread" : "all";
  const page = Math.max(1, Number(sp.page) || 1);
  const supabase = await createClient();

  let query = supabase
    .from("notifications")
    .select("*", { count: "exact" })
    .eq("recipient_id", profile.id)
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (show === "unread") query = query.eq("is_read", false);
  const { data, count, error } = await query;
  const rows = data ?? [];

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Updates about your orders, payments and assignments. They are shown here in the app only."
        actions={
          <form action={markAllNotificationsRead}>
            <Button type="submit" variant="outline">
              <CheckCheck aria-hidden /> Mark all as read
            </Button>
          </form>
        }
      />
      <div className="mb-4 flex gap-2">
        {(["all", "unread"] as const).map((v) => (
          <Button key={v} asChild size="sm" variant={show === v ? "default" : "outline"}>
            <Link href={v === "all" ? "/notifications" : "/notifications?show=unread"}>{v === "all" ? "All" : "Unread"}</Link>
          </Button>
        ))}
      </div>

      {error ? (
        <EmptyState title="Could not load notifications" description="Please refresh the page." />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={show === "unread" ? "You're all caught up" : "No notifications yet"}
          description="You will be notified here when something happens to your orders."
        />
      ) : (
        <Card className="divide-y p-0">
          {rows.map((n) => {
            const Icon = ICONS[n.type as keyof typeof ICONS] ?? Bell;
            return (
              <div key={n.id} className={cn("flex gap-3 p-4", !n.is_read && "bg-brand-sky/5")}>
                <span
                  className={cn(
                    "mt-0.5 grid size-9 shrink-0 place-items-center rounded-full",
                    n.is_read ? "bg-muted text-muted-foreground" : "bg-brand-sky/15 text-brand-sky",
                  )}
                >
                  <Icon className="size-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className={cn("text-sm", !n.is_read && "font-semibold")}>
                    {n.title}
                    {!n.is_read && <span className="sr-only"> (unread)</span>}
                  </p>
                  <p className="text-muted-foreground text-sm break-words">{n.message}</p>
                  <p className="text-muted-foreground mt-1 text-xs">{formatDateTime(n.created_at)}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {n.order_id && (
                      <Button asChild size="sm" variant="secondary">
                        <Link href={`${ORDER_PATH[profile.role]}${n.order_id}`}>View order</Link>
                      </Button>
                    )}
                    {!n.is_read && (
                      <InlineAction action={markNotificationRead} hidden={{ notificationId: String(n.id) }}>
                        Mark as read
                      </InlineAction>
                    )}
                    <InlineAction
                      action={deleteNotification}
                      hidden={{ notificationId: String(n.id) }}
                      variant="ghost"
                      title="Delete notification"
                    >
                      <Trash2 aria-hidden /> <span className="sr-only sm:not-sr-only">Delete</span>
                    </InlineAction>
                  </div>
                </div>
              </div>
            );
          })}
        </Card>
      )}
      <Pagination
        page={page}
        pageSize={PAGE_SIZE}
        total={count ?? 0}
        basePath="/notifications"
        params={{ show: show === "unread" ? "unread" : undefined }}
      />
    </>
  );
}

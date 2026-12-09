import Link from "next/link";
import { Toaster } from "@/components/common/toaster";
import { Bell, LogOut } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MobileNav, SidebarNav } from "@/components/layout/sidebar-nav";
import { logout } from "@/app/(auth)/actions";
import { getShopSettings } from "@/lib/data/settings";
import { createClient } from "@/lib/supabase/server";
import { DASHBOARD_PATH, ROLE_LABELS } from "@/lib/roles";
import type { Profile } from "@/types";

/** Shared frame for every private page: sidebar (desktop), menu sheet (mobile) and top bar. */
export async function DashboardShell({ profile, children }: { profile: Profile; children: React.ReactNode }) {
  const supabase = await createClient();
  const [settings, { count }] = await Promise.all([
    getShopSettings(),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("is_read", false),
  ]);
  const unread = count ?? 0;
  const home = DASHBOARD_PATH[profile.role];
  const logo = <Logo href={home} name={settings.shop_name} logoUrl={settings.logo_url} />;

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r bg-white lg:flex">
        <div className="flex h-16 items-center border-b px-5">{logo}</div>
        <nav aria-label="Main" className="flex-1 overflow-y-auto p-3">
          <SidebarNav role={profile.role} unread={unread} />
        </nav>
        <div className="border-t p-4 text-xs text-muted-foreground">
          Signed in as <span className="font-semibold text-brand-navy">{ROLE_LABELS[profile.role]}</span>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 border-b bg-white/90 backdrop-blur print:hidden">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <MobileNav role={profile.role} unread={unread} header={logo} />
              <div className="min-w-0 lg:hidden">{logo}</div>
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
              <Button asChild variant="ghost" size="icon" className="relative" aria-label={`Notifications, ${unread} unread`}>
                <Link href="/notifications">
                  <Bell aria-hidden />
                  {unread > 0 && (
                    <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-brand-teal ring-2 ring-white" />
                  )}
                </Link>
              </Button>
              <div className="hidden text-right sm:block">
                <p className="max-w-48 truncate text-sm font-semibold text-brand-navy">{profile.full_name}</p>
                <Badge variant="secondary" className="mt-0.5">
                  {ROLE_LABELS[profile.role]}
                </Badge>
              </div>
              <form action={logout}>
                <Button type="submit" variant="outline" size="sm" aria-label="Sign out">
                  <LogOut aria-hidden />
                  <span className="hidden sm:inline">Sign out</span>
                </Button>
              </form>
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl min-w-0 px-4 py-6 sm:px-6 lg:py-8">{children}</main>
        <Toaster />
      </div>
    </div>
  );
}

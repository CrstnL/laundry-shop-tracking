import Link from "next/link";
import {
  Bell,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Package,
  Tag,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { logout } from "@/app/(auth)/actions";
import { DASHBOARD_PATH, ROLE_LABELS } from "@/lib/roles";
import type { Profile, UserRole } from "@/types";

type NavItem = { href: string; label: string; icon: LucideIcon; soon?: boolean };

/** Menu per role. Items marked "soon" are built in Part 2. */
const NAV: Record<UserRole, NavItem[]> = {
  customer: [
    { href: "/customer", label: "Dashboard", icon: LayoutDashboard },
    { href: "/customer", label: "My Orders", icon: Package, soon: true },
    { href: "/customer", label: "Notifications", icon: Bell, soon: true },
    { href: "/account", label: "Profile", icon: UserRound },
  ],
  staff: [
    { href: "/staff", label: "Dashboard", icon: LayoutDashboard },
    { href: "/staff", label: "Assigned Orders", icon: ClipboardList, soon: true },
    { href: "/account", label: "Profile", icon: UserRound },
  ],
  admin: [
    { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
    { href: "/admin", label: "Orders", icon: Package, soon: true },
    { href: "/admin", label: "Services & Prices", icon: Tag, soon: true },
    { href: "/admin", label: "Payments", icon: Wallet, soon: true },
    { href: "/admin", label: "Users & Roles", icon: Users, soon: true },
    { href: "/account", label: "Profile", icon: UserRound },
  ],
};

/** Shared frame for every private page: top bar + side navigation. */
export function DashboardShell({ profile, children }: { profile: Profile; children: React.ReactNode }) {
  const items = NAV[profile.role];

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-20 border-b bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4">
          <Logo href={DASHBOARD_PATH[profile.role]} />
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-brand-navy">{profile.full_name}</p>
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

      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 md:grid-cols-[220px_1fr]">
        <nav aria-label="Main" className="md:sticky md:top-22 md:self-start">
          <ul className="flex gap-2 overflow-x-auto pb-1 md:flex-col md:overflow-visible">
            {items.map(({ href, label, icon: Icon, soon }) => (
              <li key={label} className="shrink-0">
                {soon ? (
                  <span
                    className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted-foreground/70"
                    title="Coming in Part 2"
                  >
                    <Icon className="size-4" aria-hidden />
                    {label}
                    <span className="ml-auto rounded-full bg-muted px-2 text-[10px] uppercase">soon</span>
                  </span>
                ) : (
                  <Link
                    href={href}
                    className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-brand-navy hover:bg-white hover:shadow-sm"
                  >
                    <Icon className="size-4 text-brand-blue" aria-hidden />
                    {label}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </nav>
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}

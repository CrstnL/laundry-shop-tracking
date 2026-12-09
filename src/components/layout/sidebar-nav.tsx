"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BarChart3,
  Bell,
  ClipboardList,
  LayoutDashboard,
  Menu,
  Package,
  PlusCircle,
  Settings,
  Shirt,
  Tag,
  UserCog,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types";

type NavItem = { href: string; label: string; icon: LucideIcon; exact?: boolean };

/** Menu per role. Each role has its own area; the server layouts block the others. */
const NAV: Record<UserRole, NavItem[]> = {
  customer: [
    { href: "/customer", label: "Dashboard", icon: LayoutDashboard, exact: true },
    { href: "/customer/orders/new", label: "New Order", icon: PlusCircle },
    { href: "/customer/orders", label: "My Orders", icon: Package },
    { href: "/customer/services", label: "Services", icon: Shirt },
    { href: "/notifications", label: "Notifications", icon: Bell },
    { href: "/account", label: "Profile", icon: UserRound },
  ],
  staff: [
    { href: "/staff", label: "Dashboard", icon: LayoutDashboard, exact: true },
    { href: "/staff/orders", label: "Assigned Orders", icon: ClipboardList },
    { href: "/notifications", label: "Notifications", icon: Bell },
    { href: "/account", label: "Profile", icon: UserRound },
  ],
  admin: [
    { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
    { href: "/admin/orders", label: "Orders", icon: Package },
    { href: "/admin/payments", label: "Payments", icon: Wallet },
    { href: "/admin/services", label: "Services & Prices", icon: Tag },
    { href: "/admin/customers", label: "Customers", icon: Users },
    { href: "/admin/staff", label: "Staff", icon: UserCog },
    { href: "/admin/reports", label: "Reports", icon: BarChart3 },
    { href: "/admin/settings", label: "Settings", icon: Settings },
    { href: "/notifications", label: "Notifications", icon: Bell },
    { href: "/account", label: "Profile", icon: UserRound },
  ],
};

function isActive(pathname: string, item: NavItem, items: NavItem[]) {
  if (item.exact) return pathname === item.href;
  if (pathname !== item.href && !pathname.startsWith(item.href + "/")) return false;
  // Prefer the most specific item (e.g. /customer/orders/new over /customer/orders).
  return !items.some((o) => o !== item && o.href.length > item.href.length && pathname.startsWith(o.href));
}

export function SidebarNav({ role, unread, onNavigate }: { role: UserRole; unread: number; onNavigate?: () => void }) {
  const pathname = usePathname();
  const items = NAV[role];
  return (
    <ul className="space-y-1">
      {items.map((item) => {
        const active = isActive(pathname, item, items);
        const Icon = item.icon;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                active
                  ? "bg-gradient-to-r from-brand-blue to-brand-sky text-white shadow-md shadow-brand-sky/30"
                  : "text-brand-navy hover:bg-brand-ice",
              )}
            >
              <Icon className={cn("size-4", active ? "text-white" : "text-brand-blue")} aria-hidden />
              {item.label}
              {item.href === "/notifications" && unread > 0 && (
                <span
                  className={cn(
                    "ml-auto rounded-full px-2 text-xs font-semibold",
                    active ? "bg-white text-brand-blue" : "bg-brand-blue text-white",
                  )}
                >
                  {unread > 99 ? "99+" : unread}
                  <span className="sr-only"> unread</span>
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Hamburger menu for phones and tablets. */
export function MobileNav({ role, unread, header }: { role: UserRole; unread: number; header: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" size="icon" className="lg:hidden" aria-label="Open menu">
          <Menu aria-hidden />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-72 bg-white p-0">
        <SheetHeader className="border-b p-4">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          {header}
        </SheetHeader>
        <nav aria-label="Main" className="p-3">
          <SidebarNav role={role} unread={unread} onNavigate={() => setOpen(false)} />
        </nav>
      </SheetContent>
    </Sheet>
  );
}

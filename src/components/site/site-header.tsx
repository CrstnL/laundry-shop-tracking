"use client";

import Link from "next/link";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/#home", label: "Home" },
  { href: "/#about", label: "About Us" },
  { href: "/#services", label: "Services" },
  { href: "/#how-it-works", label: "How It Works" },
  { href: "/#contact", label: "Contact Us" },
];

/** Public navigation bar with a collapsible menu on small screens. */
export function SiteHeader({
  logo,
  isLoggedIn,
  orderHref,
}: {
  logo: React.ReactNode;
  isLoggedIn: boolean;
  orderHref: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b border-white/60 bg-white/80 backdrop-blur-md">
      <div className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-4 px-4">
        {logo}
        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="rounded-full px-3.5 py-2 text-sm font-medium text-brand-navy transition-colors hover:bg-brand-ice hover:text-brand-blue"
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          {isLoggedIn ? (
            <Button asChild variant="ghost" className="hidden rounded-full sm:inline-flex">
              <Link href="/dashboard">My dashboard</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" className="hidden rounded-full sm:inline-flex">
                <Link href="/login">Login</Link>
              </Button>
              <Button asChild variant="outline" className="hidden rounded-full bg-white md:inline-flex">
                <Link href="/register">Register</Link>
              </Button>
            </>
          )}
          <Button
            asChild
            className="rounded-full bg-gradient-to-r from-brand-blue to-brand-sky px-5 shadow-lg shadow-brand-blue/25"
          >
            <Link href={orderHref}>Order Now</Link>
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="lg:hidden"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="site-menu"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X aria-hidden /> : <Menu aria-hidden />}
          </Button>
        </div>
      </div>
      <nav
        id="site-menu"
        aria-label="Mobile"
        className={cn("border-t bg-white px-4 pb-4 lg:hidden", open ? "block" : "hidden")}
      >
        <ul className="grid gap-1 pt-3">
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                onClick={() => setOpen(false)}
                className="block rounded-xl px-3 py-2.5 font-medium text-brand-navy hover:bg-brand-ice"
              >
                {l.label}
              </Link>
            </li>
          ))}
          {isLoggedIn ? (
            <li>
              <Link href="/dashboard" className="block rounded-xl px-3 py-2.5 font-medium text-brand-blue hover:bg-brand-ice">
                My dashboard
              </Link>
            </li>
          ) : (
            <li className="grid grid-cols-2 gap-2 pt-2">
              <Button asChild variant="outline">
                <Link href="/login">Login</Link>
              </Button>
              <Button asChild variant="secondary">
                <Link href="/register">Register</Link>
              </Button>
            </li>
          )}
        </ul>
      </nav>
    </header>
  );
}

import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import { FacebookIcon, InstagramIcon } from "@/components/brand/social-icons";
import type { ShopSettings } from "@/types";

export function SiteFooter({ settings, logo }: { settings: ShopSettings; logo: React.ReactNode }) {
  const year = new Date().getFullYear();
  return (
    <footer className="bg-brand-navy text-white/80">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-4 [&_a]:text-white [&_span]:text-white">
          {logo}
          <p className="text-sm">{settings.tagline}</p>
          <div className="flex gap-2">
            {settings.facebook_url && (
              <a
                href={settings.facebook_url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
                className="grid size-10 place-items-center rounded-full bg-white/10 hover:bg-white/20"
              >
                <FacebookIcon className="size-4" />
              </a>
            )}
            {settings.instagram_url && (
              <a
                href={settings.instagram_url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className="grid size-10 place-items-center rounded-full bg-white/10 hover:bg-white/20"
              >
                <InstagramIcon className="size-4" />
              </a>
            )}
          </div>
        </div>
        <div>
          <h2 className="mb-4 font-semibold text-white">Explore</h2>
          <ul className="space-y-2 text-sm">
            {[
              ["/#about", "About Us"],
              ["/#services", "Services"],
              ["/#how-it-works", "How It Works"],
              ["/#contact", "Contact Us"],
            ].map(([href, label]) => (
              <li key={href}>
                <Link href={href} className="hover:text-white">
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="mb-4 font-semibold text-white">Account</h2>
          <ul className="space-y-2 text-sm">
            <li>
              <Link href="/login" className="hover:text-white">
                Login
              </Link>
            </li>
            <li>
              <Link href="/register" className="hover:text-white">
                Register
              </Link>
            </li>
            <li>
              <Link href="/login?next=/customer/orders" className="hover:text-white">
                Track my order
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <h2 className="mb-4 font-semibold text-white">Contact</h2>
          <ul className="space-y-3 text-sm">
            {settings.address && (
              <li className="flex gap-2">
                <MapPin className="mt-0.5 size-4 shrink-0 text-brand-sky" aria-hidden /> {settings.address}
              </li>
            )}
            {settings.contact_phone && (
              <li className="flex gap-2">
                <Phone className="mt-0.5 size-4 shrink-0 text-brand-sky" aria-hidden /> {settings.contact_phone}
              </li>
            )}
            {settings.contact_email && (
              <li className="flex gap-2">
                <Mail className="mt-0.5 size-4 shrink-0 text-brand-sky" aria-hidden /> {settings.contact_email}
              </li>
            )}
            {settings.contact_is_sample && (
              <li className="text-xs text-white/50">Sample contact information — the owner updates it in Settings.</li>
            )}
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-white/50">
        © {year} {settings.shop_name}. All rights reserved.
      </div>
    </footer>
  );
}

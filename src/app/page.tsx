import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Bell,
  CalendarClock,
  CircleCheckBig,
  ClipboardList,
  Clock,
  HandCoins,
  Mail,
  MapPin,
  PackageCheck,
  Phone,
  ReceiptText,
  Scale,
  ShieldCheck,
  Shirt,
  Sparkles,
  Truck,
  WashingMachine,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ServiceCard } from "@/components/services/service-card";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { Button } from "@/components/ui/button";
import { getCurrentProfile } from "@/lib/auth";
import { DAY_NAMES, formatClock, getOperatingHours, getShopSettings } from "@/lib/data/settings";
import { createClient } from "@/lib/supabase/server";

/** Where "Order Now" leads for each kind of visitor. */
function orderHrefFor(role: string | undefined) {
  if (role === "customer") return "/customer/orders/new";
  if (role === "admin") return "/admin/orders/new";
  if (role === "staff") return "/staff";
  return "/login?next=/customer/orders/new";
}

export default async function HomePage() {
  // Public data only: anonymous visitors may read ACTIVE services, opening
  // hours and shop settings (RLS). Nothing else is readable without login.
  const supabase = await createClient();
  const [{ data: services }, hours, settings, profile] = await Promise.all([
    supabase.from("services").select("*").eq("is_active", true).order("category").order("name"),
    getOperatingHours(),
    getShopSettings(),
    getCurrentProfile(),
  ]);
  const mainServices = (services ?? []).filter((s) => s.category === "main");
  const addOns = (services ?? []).filter((s) => s.category === "add_on");
  const orderHref = orderHrefFor(profile?.role);
  const logo = <Logo name={settings.shop_name} logoUrl={settings.logo_url} />;
  const fastest = Math.min(...mainServices.map((s) => s.turnaround_hours), 24);

  return (
    <div className="bg-background">
      <SiteHeader logo={logo} isLoggedIn={Boolean(profile)} orderHref={orderHref} />

      {/* ------------------------------------------------ Hero */}
      <section id="home" className="relative scroll-mt-20 overflow-hidden bg-bubbles">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 pt-12 pb-20 lg:grid-cols-[1.05fr_1fr] lg:pt-20">
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-700">
            <span className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-brand-blue shadow-sm">
              <Sparkles className="size-4" aria-hidden /> Professional laundry care
            </span>
            <h1 className="mt-6 text-4xl leading-[1.1] font-extrabold sm:text-5xl lg:text-6xl">
              Fresh Clothes.{" "}
              <span className="bg-gradient-to-r from-brand-blue to-brand-teal bg-clip-text text-transparent">
                Hassle-Free Laundry.
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-muted-foreground">
              {settings.shop_name} washes, dries, folds and presses your laundry with care. Order online, get a
              reference number, and follow every step until your clothes are ready.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button
                asChild
                size="lg"
                className="h-12 rounded-full bg-gradient-to-r from-brand-blue to-brand-sky px-7 shadow-lg shadow-brand-blue/30"
              >
                <Link href={orderHref}>
                  Order Now <ArrowRight aria-hidden />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-12 rounded-full bg-white px-7">
                <Link href="#services">View Services</Link>
              </Button>
            </div>
            <ul className="mt-10 grid max-w-lg grid-cols-3 gap-3">
              {[
                { icon: Scale, text: "Weighed at the counter" },
                { icon: ShieldCheck, text: "Inspected before washing" },
                { icon: Bell, text: "Updates at every step" },
              ].map(({ icon: Icon, text }) => (
                <li key={text} className="rounded-2xl bg-white/80 p-3 text-xs font-medium text-brand-navy shadow-sm">
                  <Icon className="mb-1.5 size-5 text-brand-teal" aria-hidden />
                  {text}
                </li>
              ))}
            </ul>
          </div>

          <div className="relative mx-auto w-full max-w-xl animate-in fade-in zoom-in-95 duration-700">
            <Image
              src="/images/hero-laundry.svg"
              alt="Washing machines and a basket of freshly folded towels"
              width={640}
              height={560}
              priority
              className="h-auto w-full drop-shadow-xl"
            />
            <div className="absolute top-[22%] -left-2 hidden items-center gap-2 rounded-2xl bg-white px-4 py-3 shadow-lg sm:flex">
              <span className="grid size-9 place-items-center rounded-xl bg-brand-cyan text-brand-teal">
                <Clock className="size-5" aria-hidden />
              </span>
              <span className="text-sm leading-tight">
                <span className="block font-bold text-brand-navy">Ready in {fastest} hrs</span>
                <span className="text-xs text-muted-foreground">for standard services</span>
              </span>
            </div>
            <div className="absolute -right-2 bottom-[12%] hidden items-center gap-2 rounded-2xl bg-white px-4 py-3 shadow-lg sm:flex">
              <span className="grid size-9 place-items-center rounded-xl bg-brand-ice text-brand-blue">
                <PackageCheck className="size-5" aria-hidden />
              </span>
              <span className="text-sm leading-tight">
                <span className="block font-bold text-brand-navy">Quality checked</span>
                <span className="text-xs text-muted-foreground">before every release</span>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ About */}
      <section id="about" className="scroll-mt-20 py-20">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 lg:grid-cols-2">
          <Image
            src="/images/about-laundry.svg"
            alt="A pressed shirt on a hanger beside folded clothes and an iron"
            width={560}
            height={460}
            className="mx-auto h-auto w-full max-w-lg"
          />
          <div>
            <p className="font-semibold tracking-wide text-brand-teal uppercase">About us</p>
            <h2 className="mt-2 text-3xl font-extrabold sm:text-4xl">Laundry care you can count on</h2>
            <p className="mt-5 text-muted-foreground">{settings.about_text}</p>
            <ul className="mt-8 grid gap-4 sm:grid-cols-2">
              {[
                { icon: Clock, title: "Convenience", text: "Order online and drop off or schedule a pickup." },
                { icon: Sparkles, title: "Cleanliness", text: "Separate washing, quality detergents, clean folding." },
                { icon: BadgeCheck, title: "Quality", text: "A six-point checklist before any order is released." },
                { icon: ShieldCheck, title: "Reliability", text: "Weights, stages and payments are all recorded." },
              ].map(({ icon: Icon, title, text }) => (
                <li key={title} className="flex gap-3 rounded-2xl bg-white p-4 shadow-sm">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-ice text-brand-blue">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span>
                    <span className="block font-bold text-brand-navy">{title}</span>
                    <span className="text-sm text-muted-foreground">{text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ Services (live from Supabase) */}
      <section id="services" className="scroll-mt-20 bg-gradient-to-b from-brand-ice/60 to-background py-20">
        <div className="mx-auto max-w-7xl px-4">
          <div className="mx-auto max-w-2xl text-center">
            <p className="font-semibold tracking-wide text-brand-teal uppercase">Our services</p>
            <h2 className="mt-2 text-3xl font-extrabold sm:text-4xl">Care for every kind of fabric</h2>
            <p className="mt-4 text-muted-foreground">
              Current prices from our price list. Your final charge is based on the weight or item count confirmed
              by our staff when we receive your laundry.
            </p>
          </div>

          {mainServices.length === 0 ? (
            <p className="mt-10 text-center text-muted-foreground">No services are available right now.</p>
          ) : (
            <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {mainServices.map((s) => (
                <ServiceCard key={s.id} service={s} />
              ))}
            </div>
          )}

          {addOns.length > 0 && (
            <div className="mt-12">
              <h3 className="text-center text-xl font-bold">Add-ons for extra care</h3>
              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {addOns.map((s) => (
                  <ServiceCard key={s.id} service={s} className="p-5" />
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ------------------------------------------------ How it works */}
      <section id="how-it-works" className="scroll-mt-20 py-20">
        <div className="mx-auto max-w-7xl px-4">
          <div className="mx-auto max-w-2xl text-center">
            <p className="font-semibold tracking-wide text-brand-teal uppercase">How it works</p>
            <h2 className="mt-2 text-3xl font-extrabold sm:text-4xl">Clean laundry in five easy steps</h2>
          </div>
          <ol className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { icon: Shirt, title: "Choose a service", text: "Pick the services and add-ons you need." },
              { icon: ClipboardList, title: "Submit your order", text: "Get a unique reference number right away." },
              {
                icon: settings.pickup_enabled ? Truck : WashingMachine,
                title: settings.pickup_enabled ? "Drop off or schedule pickup" : "Bring your laundry",
                text: "Come at your chosen time slot. We weigh and inspect it with you.",
              },
              { icon: CalendarClock, title: "Track processing", text: "See washing, drying, folding and checks live." },
              { icon: HandCoins, title: "Pay and collect", text: "Pay the confirmed amount and take home fresh clothes." },
            ].map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="relative rounded-3xl bg-white p-6 shadow-sm ring-1 ring-brand-ice">
                <span className="absolute top-5 right-5 text-4xl font-extrabold text-brand-ice">{i + 1}</span>
                <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-brand-sky to-brand-blue text-white shadow-md shadow-brand-sky/30">
                  <Icon className="size-6" aria-hidden />
                </span>
                <h3 className="mt-5 font-bold">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ------------------------------------------------ Why choose us */}
      <section className="py-4">
        <div className="mx-auto max-w-7xl px-4">
          <div className="grid gap-10 rounded-[2.5rem] bg-gradient-to-br from-brand-blue via-brand-sky to-brand-teal p-8 text-white shadow-xl shadow-brand-blue/20 sm:p-12 lg:grid-cols-[1fr_1.4fr]">
            <div>
              <p className="font-semibold tracking-wide text-white/80 uppercase">Why choose us</p>
              <h2 className="mt-2 text-3xl font-extrabold text-white sm:text-4xl">Every order handled with care</h2>
              <p className="mt-4 text-white/85">
                From the moment you submit your order to the moment you collect it, each step is recorded so you
                always know where your laundry is.
              </p>
              <Button asChild size="lg" variant="secondary" className="mt-8 h-12 rounded-full px-7">
                <Link href={orderHref}>Start your order</Link>
              </Button>
            </div>
            <ul className="grid gap-4 sm:grid-cols-2">
              {[
                { icon: BadgeCheck, title: "Quality service", text: "Trained staff and a final quality checklist." },
                { icon: Bell, title: "Reliable order tracking", text: "Status and processing updates in your account." },
                { icon: ReceiptText, title: "Transparent pricing", text: "Rates, minimums and fees shown before you order." },
                { icon: ClipboardList, title: "Organized processing", text: "Tagged bags, recorded weights and assigned staff." },
                { icon: CircleCheckBig, title: "Convenient experience", text: "Book a time slot and pay when you collect." },
                { icon: ShieldCheck, title: "Secure accounts", text: "Only you can see your orders and payments." },
              ].map(({ icon: Icon, title, text }) => (
                <li key={title} className="rounded-2xl bg-white/12 p-5 ring-1 ring-white/20 backdrop-blur-sm">
                  <Icon className="size-6 text-white" aria-hidden />
                  <p className="mt-3 font-bold text-white">{title}</p>
                  <p className="mt-1 text-sm text-white/80">{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ Contact & hours */}
      <section id="contact" className="scroll-mt-20 py-20">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 lg:grid-cols-2">
          <div className="rounded-3xl bg-white p-8 shadow-sm">
            <p className="font-semibold tracking-wide text-brand-teal uppercase">Contact us</p>
            <h2 className="mt-2 text-3xl font-extrabold">Visit or message us</h2>
            <ul className="mt-6 space-y-4">
              {settings.address && (
                <li className="flex gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-ice text-brand-blue">
                    <MapPin className="size-5" aria-hidden />
                  </span>
                  <span>
                    <span className="block text-sm text-muted-foreground">Address</span>
                    <span className="font-medium text-brand-navy">{settings.address}</span>
                  </span>
                </li>
              )}
              {settings.contact_phone && (
                <li className="flex gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-ice text-brand-blue">
                    <Phone className="size-5" aria-hidden />
                  </span>
                  <span>
                    <span className="block text-sm text-muted-foreground">Phone</span>
                    <a href={`tel:${settings.contact_phone}`} className="font-medium text-brand-navy hover:underline">
                      {settings.contact_phone}
                    </a>
                  </span>
                </li>
              )}
              {settings.contact_email && (
                <li className="flex gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-ice text-brand-blue">
                    <Mail className="size-5" aria-hidden />
                  </span>
                  <span>
                    <span className="block text-sm text-muted-foreground">Email</span>
                    <a href={`mailto:${settings.contact_email}`} className="font-medium text-brand-navy hover:underline">
                      {settings.contact_email}
                    </a>
                  </span>
                </li>
              )}
            </ul>
            {settings.contact_is_sample && (
              <p className="mt-6 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
                Sample contact information. The shop owner can update it in Admin → Settings.
              </p>
            )}
            <div className="mt-6 flex flex-wrap gap-2 text-sm">
              <span className="rounded-full bg-brand-ice px-3 py-1 font-medium text-brand-navy">In-store drop-off</span>
              {settings.pickup_enabled && (
                <span className="rounded-full bg-brand-ice px-3 py-1 font-medium text-brand-navy">Laundry pickup</span>
              )}
              {settings.delivery_enabled && (
                <span className="rounded-full bg-brand-ice px-3 py-1 font-medium text-brand-navy">Home delivery</span>
              )}
            </div>
          </div>
          <div className="rounded-3xl bg-white p-8 shadow-sm">
            <h2 className="flex items-center gap-2 text-2xl font-extrabold">
              <Clock className="size-6 text-brand-teal" aria-hidden /> Business hours
            </h2>
            <ul className="mt-6 divide-y">
              {hours.map((h) => (
                <li key={h.day_of_week} className="flex justify-between gap-4 py-3 text-sm">
                  <span className="font-medium text-brand-navy">{DAY_NAMES[h.day_of_week]}</span>
                  <span className={h.is_closed ? "text-rose-600" : "text-muted-foreground"}>
                    {h.is_closed ? "Closed" : `${formatClock(h.opens_at)} – ${formatClock(h.closes_at)}`}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <SiteFooter settings={settings} logo={<Logo name={settings.shop_name} logoUrl={settings.logo_url} />} />
    </div>
  );
}

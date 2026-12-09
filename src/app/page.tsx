import Link from "next/link";
import {
  BadgeCheck,
  Bell,
  Clock,
  Droplets,
  MapPin,
  Phone,
  Scale,
  Shirt,
  ShieldCheck,
  Sparkles,
  Timer,
  WashingMachine,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { formatPeso } from "@/lib/utils";
import { PRICING_UNIT_LABELS, type PricingUnit } from "@/types";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "07:00:00" → "7:00 AM" */
function formatTime(t: string | null) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${suffix}`;
}

export default async function HomePage() {
  // Public data: anonymous visitors may read ACTIVE services and the opening
  // hours (RLS policies "services: visitors read active services" and
  // "operating_hours: everyone reads"). Nothing else is readable without login.
  const supabase = await createClient();
  const [{ data: services }, { data: hours }, { data: userData }] = await Promise.all([
    supabase.from("services").select("*").eq("is_active", true).order("category").order("name"),
    supabase.from("operating_hours").select("*").order("day_of_week"),
    supabase.auth.getUser(),
  ]);
  const isLoggedIn = Boolean(userData.user);
  const mainServices = (services ?? []).filter((s) => s.category === "main");
  const addOns = (services ?? []).filter((s) => s.category === "add_on");

  return (
    <div className="bg-bubbles">
      {/* ------------------------------------------------ Header */}
      <header className="mx-auto flex max-w-7xl items-center justify-between px-4 py-5">
        <Logo />
        <nav className="flex items-center gap-1 sm:gap-2" aria-label="Main">
          <Link href="#services" className="hidden rounded-full px-4 py-2 text-sm font-medium hover:bg-white sm:block">
            Services
          </Link>
          <Link href="#how" className="hidden rounded-full px-4 py-2 text-sm font-medium hover:bg-white md:block">
            How it works
          </Link>
          <Link href="#hours" className="hidden rounded-full px-4 py-2 text-sm font-medium hover:bg-white md:block">
            Hours
          </Link>
          {isLoggedIn ? (
            <Button asChild className="rounded-full">
              <Link href="/dashboard">My dashboard</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" className="rounded-full">
                <Link href="/login">Sign in</Link>
              </Button>
              <Button asChild className="rounded-full">
                <Link href="/register">Get started</Link>
              </Button>
            </>
          )}
        </nav>
      </header>

      {/* ------------------------------------------------ Hero */}
      <section className="mx-auto grid max-w-7xl items-center gap-10 px-4 pb-16 pt-6 lg:grid-cols-2 lg:pt-12">
        <div>
          <Badge className="rounded-full bg-white px-3 py-1 text-brand-blue shadow-sm" variant="secondary">
            <Sparkles aria-hidden /> Laundry made simple
          </Badge>
          <h1 className="mt-5 text-4xl font-extrabold leading-tight sm:text-5xl">
            Clean clothes, <span className="text-brand-blue">zero guesswork.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted-foreground">
            Book a laundry order online, get a reference number, and watch it move from weighing to
            washing to ready-for-pickup — with verified weights and clear prices.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg" className="h-12 rounded-full px-7 shadow-lg shadow-brand-blue/25">
              <Link href={isLoggedIn ? "/dashboard" : "/register"}>Start an order</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-12 rounded-full bg-white px-7">
              <Link href="#services">View prices</Link>
            </Button>
          </div>
          <dl className="mt-10 flex flex-wrap gap-4">
            {[
              { k: "24h", v: "standard turnaround" },
              { k: `${mainServices.length}`, v: "laundry services" },
              { k: "100%", v: "orders tracked" },
            ].map((s) => (
              <div key={s.v} className="rounded-2xl bg-white px-5 py-3 shadow-sm">
                <dt className="text-2xl font-extrabold text-brand-blue">{s.k}</dt>
                <dd className="text-xs text-muted-foreground">{s.v}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Illustration built from icons (no external images needed) */}
        <div className="relative mx-auto aspect-square w-full max-w-md">
          <div className="absolute inset-6 rounded-[3rem] bg-gradient-to-br from-brand-sky to-brand-blue shadow-2xl shadow-brand-blue/30" />
          <div className="absolute inset-0 grid place-items-center">
            <WashingMachine className="size-48 text-white drop-shadow-lg" strokeWidth={1.2} aria-hidden />
          </div>
          <div className="absolute -left-2 top-10 flex items-center gap-2 rounded-2xl bg-white px-4 py-3 shadow-lg">
            <Scale className="size-5 text-brand-teal" aria-hidden />
            <span className="text-sm font-semibold">6.4 kg verified</span>
          </div>
          <div className="absolute -right-2 bottom-16 flex items-center gap-2 rounded-2xl bg-white px-4 py-3 shadow-lg">
            <Bell className="size-5 text-brand-blue" aria-hidden />
            <span className="text-sm font-semibold">Ready for pickup!</span>
          </div>
          <Droplets className="absolute right-10 top-4 size-10 text-brand-teal/60" aria-hidden />
        </div>
      </section>

      {/* ------------------------------------------------ Feature row */}
      <section className="mx-auto grid max-w-7xl gap-4 px-4 pb-20 sm:grid-cols-3">
        {[
          { icon: Scale, title: "Honest weighing", text: "Your estimate becomes a verified weight at the counter." },
          { icon: ShieldCheck, title: "Careful inspection", text: "Stains and damage are noted before washing begins." },
          { icon: BadgeCheck, title: "Quality checked", text: "Every order passes a final check before release." },
        ].map(({ icon: Icon, title, text }) => (
          <Card key={title} className="rounded-3xl border-0 shadow-sm">
            <CardContent className="flex gap-4">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-cyan text-brand-teal">
                <Icon aria-hidden />
              </span>
              <div>
                <h3 className="font-bold">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{text}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </section>

      {/* ------------------------------------------------ Services & prices (live from Supabase) */}
      <section id="services" className="bg-white/70 py-20">
        <div className="mx-auto max-w-7xl px-4">
          <Badge variant="secondary" className="rounded-full">Price guide</Badge>
          <h2 className="mt-3 text-3xl font-extrabold">Choose your service</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Prices shown are current rates. Your final charge is based on the weight or item count
            confirmed by our staff.
          </p>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {mainServices.map((s) => (
              <Card key={s.id} className="rounded-3xl border-0 shadow-md shadow-brand-sky/10">
                <CardContent className="flex h-full flex-col">
                  <span className="grid size-11 place-items-center rounded-2xl bg-brand-ice text-brand-blue">
                    <Shirt aria-hidden />
                  </span>
                  <h3 className="mt-4 text-lg font-bold">{s.name}</h3>
                  <p className="mt-1 flex-1 text-sm text-muted-foreground">{s.description}</p>
                  <p className="mt-4">
                    {s.pricing_unit === "quotation" ? (
                      <span className="text-xl font-extrabold text-brand-blue">Quoted after inspection</span>
                    ) : (
                      <>
                        <span className="text-2xl font-extrabold text-brand-blue">{formatPeso(s.rate)}</span>{" "}
                        <span className="text-sm text-muted-foreground">
                          {PRICING_UNIT_LABELS[s.pricing_unit as PricingUnit]}
                        </span>
                      </>
                    )}
                  </p>
                  <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                    <Timer className="size-3.5" aria-hidden /> About {s.turnaround_hours} hours
                    {Number(s.minimum_charge) > 0 && <> · minimum {formatPeso(s.minimum_charge)}</>}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>

          {addOns.length > 0 && (
            <div className="mt-10 rounded-3xl bg-brand-ice p-6">
              <h3 className="font-bold">Add-ons</h3>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {addOns.map((a) => (
                  <li key={a.id} className="flex items-center justify-between rounded-2xl bg-white px-4 py-3 text-sm">
                    <span>{a.name}</span>
                    <span className="font-semibold text-brand-blue">+{formatPeso(a.rate)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* ------------------------------------------------ How it works */}
      <section id="how" className="mx-auto max-w-7xl px-4 py-20">
        <h2 className="text-3xl font-extrabold">How your order moves</h2>
        <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Submit", "Pick services and estimate the weight. You get a reference number."],
            ["Weigh & inspect", "Staff record the actual weight and note any stains or damage."],
            ["Wash & check", "Your laundry is processed and passes a quality check."],
            ["Pick up", "We notify you when it's ready. Pay the balance and collect."],
          ].map(([title, text], i) => (
            <li key={title} className="rounded-3xl bg-white p-6 shadow-sm">
              <span className="grid size-9 place-items-center rounded-full bg-brand-blue text-sm font-bold text-white">
                {i + 1}
              </span>
              <h3 className="mt-4 font-bold">{title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ------------------------------------------------ Hours & contact */}
      <section id="hours" className="mx-auto max-w-7xl px-4 pb-20">
        <div className="grid gap-6 rounded-[2rem] bg-gradient-to-r from-brand-blue to-brand-sky p-8 text-white lg:grid-cols-2">
          <div>
            <h2 className="text-3xl font-extrabold text-white">Opening hours</h2>
            <ul className="mt-6 space-y-2 text-sm">
              {(hours ?? []).map((h) => (
                <li key={h.day_of_week} className="flex max-w-sm justify-between border-b border-white/20 pb-2">
                  <span>{DAYS[h.day_of_week]}</span>
                  <span className="font-semibold">
                    {h.is_closed ? "Closed" : `${formatTime(h.opens_at)} – ${formatTime(h.closes_at)}`}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col justify-center gap-4 text-sm">
            <p className="flex items-center gap-3">
              <Clock aria-hidden /> Last drop-off one hour before closing.
            </p>
            <p className="flex items-center gap-3">
              <MapPin aria-hidden /> Shop address is set by the administrator.
            </p>
            <p className="flex items-center gap-3">
              <Phone aria-hidden /> Contact details are shown on your order page.
            </p>
            <Button asChild size="lg" variant="secondary" className="mt-2 w-fit rounded-full">
              <Link href={isLoggedIn ? "/dashboard" : "/register"}>Create a free account</Link>
            </Button>
          </div>
        </div>
      </section>

      <footer className="border-t bg-white py-6 text-center text-sm text-muted-foreground">
        © {new Date().getFullYear()} FreshFold Laundry · Laundry Shop Order and Tracking System
      </footer>
    </div>
  );
}

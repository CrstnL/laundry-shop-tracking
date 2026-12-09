import { CircleCheck, ShieldCheck, Sparkles, Timer } from "lucide-react";
import { Logo } from "@/components/brand/logo";

/** Shared two-column layout for login / register / password pages. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-bubbles min-h-screen">
      <div className="mx-auto grid min-h-screen max-w-6xl items-center gap-10 px-4 py-10 lg:grid-cols-2">
        <section className="hidden lg:block">
          <Logo />
          <h1 className="mt-10 text-4xl font-extrabold leading-tight">
            Fresh laundry,
            <br />
            <span className="text-brand-blue">tracked every step.</span>
          </h1>
          <p className="mt-4 max-w-md text-muted-foreground">
            Drop off your laundry, follow it from weighing to folding, and get notified the moment
            it&apos;s ready for pickup.
          </p>
          <ul className="mt-8 space-y-3 text-sm">
            {[
              { icon: Timer, text: "Real-time status from intake to release" },
              { icon: CircleCheck, text: "Verified weight and transparent pricing" },
              { icon: ShieldCheck, text: "Your orders are visible only to you and the shop" },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <span className="grid size-8 place-items-center rounded-full bg-white text-brand-teal shadow-sm">
                  <Icon className="size-4" aria-hidden />
                </span>
                {text}
              </li>
            ))}
          </ul>
          <Sparkles className="mt-10 size-10 text-brand-sky/40" aria-hidden />
        </section>

        <main className="w-full">
          <div className="mb-6 flex justify-center lg:hidden">
            <Logo />
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}

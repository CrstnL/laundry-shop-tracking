"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  CircleAlert,
  ClipboardList,
  Info,
  LoaderCircle,
  Shirt,
  Store,
  Truck,
} from "lucide-react";
import { FormMessage } from "@/components/forms/form-message";
import { ServiceIcon } from "@/components/services/service-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { placeOrder } from "@/lib/actions/orders";
import { getScheduleSlots, type Slot } from "@/lib/actions/schedule";
import { cn, formatPeso, formatTime, formatTurnaround } from "@/lib/utils";
import {
  FRAGRANCES,
  FRAGRANCE_LABELS,
  PRICING_UNIT_LABELS,
  type ActionResult,
  type PricingUnit,
  type Service,
} from "@/types";

type Settings = {
  pickup_enabled: boolean;
  delivery_enabled: boolean;
  delivery_fee: number;
  booking_days_ahead: number;
};

type Line = { qty: string; notes: string };

const STEPS = [
  { label: "Services", icon: Shirt },
  { label: "Laundry details", icon: ClipboardList },
  { label: "Schedule", icon: CalendarDays },
  { label: "Review", icon: Check },
] as const;

const QTY_LABEL: Partial<Record<PricingUnit, string>> = {
  per_kg: "Estimated weight (kg)",
  per_piece: "Number of pieces",
  per_load: "Number of loads",
};

/** Same formula as the database's generated line_total column, using the customer's estimate. */
function estimateLine(s: Service, qty: number | null) {
  if (s.pricing_unit === "quotation" || s.rate == null) return null;
  const rate = Number(s.rate);
  const min = Number(s.minimum_charge);
  if (s.pricing_unit === "flat") return Math.max(rate, min);
  return Math.max(Math.round(rate * (qty ?? 0) * 100) / 100, min);
}

function todayManila(offset = 0) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(Date.now() + offset * 86_400_000));
}

/**
 * Multi-step order form. Steps 1–3 collect the order, step 4 shows the
 * estimate, and "Submit order" sends everything to the placeOrder Server
 * Action in one request. A request id generated once per form makes a
 * double click or a retry return the same order instead of a duplicate.
 */
export function OrderWizard({
  services,
  settings,
  defaultAddress,
  customers,
}: {
  services: Service[];
  settings: Settings;
  defaultAddress: string;
  /** Present only for admins encoding a walk-in order. */
  customers?: { id: string; full_name: string; email: string; phone: string | null; address: string | null }[];
}) {
  const isWalkIn = Boolean(customers);
  const [step, setStep] = useState(0);
  const [stepError, setStepError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Record<string, Line>>({});
  const [customerId, setCustomerId] = useState("");
  const [bags, setBags] = useState("");
  const [fragrance, setFragrance] = useState("");
  const [instructions, setInstructions] = useState("");
  const [handling, setHandling] = useState("");
  const [collection, setCollection] = useState<"drop_off" | "pickup">("drop_off");
  const [release, setRelease] = useState<"pickup" | "delivery">("pickup");
  const [address, setAddress] = useState(defaultAddress);
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [day, setDay] = useState("");
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slotError, setSlotError] = useState<string | null>(null);
  const [slot, setSlot] = useState("");
  const [loadingSlots, startLoadingSlots] = useTransition();
  const requestId = useRef<string | null>(null);

  const [state, formAction, submitting] = useActionState(
    async (prev: ActionResult | null, formData: FormData) => {
      // One id per form: retries and double clicks reuse it, so the
      // database returns the first order instead of creating another.
      requestId.current ??= crypto.randomUUID();
      formData.set("clientRequestId", requestId.current);
      return placeOrder(prev, formData);
    },
    null,
  );

  const main = services.filter((s) => s.category === "main");
  const addOns = services.filter((s) => s.category === "add_on");
  const chosen = services.filter((s) => selected[s.id]);
  const needsAddress = collection === "pickup" || release === "delivery";
  const fee = needsAddress ? Number(settings.delivery_fee) : 0;

  const estimateRows = chosen.map((s) => {
    const qty = selected[s.id].qty ? Number(selected[s.id].qty) : null;
    return { service: s, qty, amount: estimateLine(s, qty) };
  });
  const estimate = {
    rows: estimateRows,
    total: estimateRows.reduce((sum, r) => sum + (r.amount ?? 0), 0) + fee,
    quoted: estimateRows.some((r) => r.amount == null),
  };

  const toggle = (s: Service) =>
    setSelected((cur) => {
      const next = { ...cur };
      if (next[s.id]) delete next[s.id];
      else next[s.id] = { qty: "", notes: "" };
      return next;
    });

  function validate(current: number): string | null {
    if (current === 0) {
      if (isWalkIn && !customerId) return "Choose the customer for this walk-in order.";
      if (!chosen.some((s) => s.category === "main")) return "Select at least one main laundry service.";
      for (const s of chosen) {
        if (QTY_LABEL[s.pricing_unit as PricingUnit]) {
          const q = Number(selected[s.id].qty);
          if (!selected[s.id].qty || !(q > 0) || q > 500) return `Enter a valid quantity for "${s.name}".`;
        }
      }
    }
    if (current === 1 && bags && !(Number(bags) >= 1 && Number(bags) <= 50)) return "Number of bags must be 1 to 50.";
    if (current === 2) {
      if (needsAddress && address.trim().length < 5) return "Enter the address for pickup or delivery.";
      if (!isWalkIn && !slot) return "Choose your preferred date and time slot.";
      if (recipientPhone && !/^[0-9+() -]{7,20}$/.test(recipientPhone)) return "Enter a valid recipient phone number.";
    }
    return null;
  }

  function next() {
    const err = validate(step);
    setStepError(err);
    if (!err) setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  function loadSlots(value: string) {
    setDay(value);
    setSlot("");
    setSlots(null);
    setSlotError(null);
    if (!value) return;
    startLoadingSlots(async () => {
      const res = await getScheduleSlots(value);
      setSlots(res.slots);
      setSlotError(res.error ?? (res.slots.length === 0 ? "The shop is closed on this day. Please pick another date." : null));
    });
  }

  const items = chosen.map((s) => ({
    serviceId: s.id,
    estimatedQuantity: selected[s.id].qty ? Number(selected[s.id].qty) : undefined,
    notes: selected[s.id].notes || undefined,
  }));

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="min-w-0">
        {/* Stepper */}
        <ol className="mb-6 grid grid-cols-4 gap-2" aria-label="Order steps">
          {STEPS.map((s, i) => (
            <li key={s.label}>
              <button
                type="button"
                onClick={() => i < step && setStep(i)}
                disabled={i > step}
                aria-current={i === step ? "step" : undefined}
                className={cn(
                  "flex w-full flex-col items-center gap-1.5 rounded-2xl p-2 text-center text-xs font-semibold transition sm:flex-row sm:p-3 sm:text-left sm:text-sm",
                  i === step && "bg-white text-brand-blue shadow-sm",
                  i < step && "text-brand-navy hover:bg-white/70",
                  i > step && "text-muted-foreground",
                )}
              >
                <span
                  className={cn(
                    "grid size-8 shrink-0 place-items-center rounded-full",
                    i < step && "bg-brand-teal text-white",
                    i === step && "bg-gradient-to-br from-brand-sky to-brand-blue text-white",
                    i > step && "bg-muted",
                  )}
                >
                  {i < step ? <Check className="size-4" aria-hidden /> : i + 1}
                </span>
                {s.label}
              </button>
            </li>
          ))}
        </ol>

        <div className="rounded-3xl bg-white p-5 shadow-sm sm:p-7">
          {/* STEP 1 — services */}
          {step === 0 && (
            <div className="space-y-6">
              {isWalkIn && (
                <div className="space-y-1.5">
                  <Label htmlFor="customerId">Customer</Label>
                  <NativeSelect
                    id="customerId"
                    value={customerId}
                    onChange={(e) => {
                      setCustomerId(e.target.value);
                      const c = customers!.find((x) => x.id === e.target.value);
                      if (c?.address) setAddress(c.address);
                    }}
                  >
                    <option value="">Choose a registered customer…</option>
                    {customers!.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.full_name} — {c.email}
                        {c.phone ? ` · ${c.phone}` : ""}
                      </option>
                    ))}
                  </NativeSelect>
                  <p className="text-xs text-muted-foreground">
                    New walk-in customer? Create their account first in Customers → Add customer.
                  </p>
                </div>
              )}
              <ServicePicker
                title="1. Choose your laundry services"
                list={main}
                selected={selected}
                onToggle={toggle}
                onChange={(id, line) => setSelected((cur) => ({ ...cur, [id]: line }))}
              />
              {addOns.length > 0 && (
                <ServicePicker
                  title="Optional add-ons"
                  list={addOns}
                  selected={selected}
                  onToggle={toggle}
                  onChange={(id, line) => setSelected((cur) => ({ ...cur, [id]: line }))}
                />
              )}
            </div>
          )}

          {/* STEP 2 — laundry information */}
          {step === 1 && (
            <div className="space-y-5">
              <h2 className="text-lg font-bold">2. Tell us about your laundry</h2>
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="bags">Number of bags (optional)</Label>
                  <Input
                    id="bags"
                    type="number"
                    min={1}
                    max={50}
                    inputMode="numeric"
                    value={bags}
                    onChange={(e) => setBags(e.target.value)}
                    className="h-11 bg-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="fragrance">Fragrance preference</Label>
                  <NativeSelect id="fragrance" value={fragrance} onChange={(e) => setFragrance(e.target.value)}>
                    <option value="">No preference</option>
                    {FRAGRANCES.map((f) => (
                      <option key={f} value={f}>
                        {FRAGRANCE_LABELS[f]}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="instructions">Special instructions</Label>
                <Textarea
                  id="instructions"
                  maxLength={1000}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="e.g. Separate whites, use cold water for dark clothes"
                  className="min-h-24 bg-white"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="handling">Special handling notes</Label>
                <Textarea
                  id="handling"
                  maxLength={500}
                  value={handling}
                  onChange={(e) => setHandling(e.target.value)}
                  placeholder="e.g. Delicate silk blouse, hang dry only"
                  className="min-h-20 bg-white"
                />
              </div>
              <p className="flex gap-2 rounded-xl bg-brand-ice/60 p-3 text-sm text-brand-navy">
                <Info className="mt-0.5 size-4 shrink-0 text-brand-blue" aria-hidden />
                Hypoallergenic detergent and premium fabric softener are available as add-ons in step 1.
              </p>
            </div>
          )}

          {/* STEP 3 — schedule */}
          {step === 2 && (
            <div className="space-y-6">
              <h2 className="text-lg font-bold">3. How and when</h2>
              <fieldset className="space-y-2">
                <legend className="mb-2 text-sm font-semibold">How will the shop get your laundry?</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Choice
                    name="collection"
                    checked={collection === "drop_off"}
                    onSelect={() => setCollection("drop_off")}
                    icon={Store}
                    title="Drop-off at the shop"
                    text="Bring your laundry at your chosen time."
                  />
                  <Choice
                    name="collection"
                    checked={collection === "pickup"}
                    onSelect={() => setCollection("pickup")}
                    disabled={!settings.pickup_enabled}
                    icon={Truck}
                    title="Pickup from my address"
                    text={settings.pickup_enabled ? `Fee ${formatPeso(settings.delivery_fee)}` : "Not offered right now"}
                  />
                </div>
              </fieldset>
              <fieldset className="space-y-2">
                <legend className="mb-2 text-sm font-semibold">How will you get it back?</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Choice
                    name="release"
                    checked={release === "pickup"}
                    onSelect={() => setRelease("pickup")}
                    icon={Store}
                    title="Collect at the shop"
                    text="We notify you when it is ready."
                  />
                  <Choice
                    name="release"
                    checked={release === "delivery"}
                    onSelect={() => setRelease("delivery")}
                    disabled={!settings.delivery_enabled}
                    icon={Truck}
                    title="Deliver to my address"
                    text={settings.delivery_enabled ? `Fee ${formatPeso(settings.delivery_fee)}` : "Not offered right now"}
                  />
                </div>
              </fieldset>
              {needsAddress && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="address">Address for pickup / delivery</Label>
                    <Textarea
                      id="address"
                      maxLength={300}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="min-h-20 bg-white"
                    />
                  </div>
                  {release === "delivery" && (
                    <>
                      <div className="space-y-1.5">
                        <Label htmlFor="rname">Recipient name (optional)</Label>
                        <Input id="rname" value={recipientName} maxLength={120} onChange={(e) => setRecipientName(e.target.value)} className="h-11 bg-white" />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="rphone">Recipient phone (optional)</Label>
                        <Input id="rphone" type="tel" value={recipientPhone} onChange={(e) => setRecipientPhone(e.target.value)} className="h-11 bg-white" />
                      </div>
                    </>
                  )}
                </div>
              )}
              <div className="space-y-3">
                <div className="max-w-xs space-y-1.5">
                  <Label htmlFor="day">
                    Preferred {collection === "pickup" ? "pickup" : "drop-off"} date{isWalkIn ? " (optional)" : ""}
                  </Label>
                  <Input
                    id="day"
                    type="date"
                    min={todayManila()}
                    max={todayManila(settings.booking_days_ahead)}
                    value={day}
                    onChange={(e) => loadSlots(e.target.value)}
                    className="h-11 bg-white"
                  />
                </div>
                {loadingSlots && (
                  <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <LoaderCircle className="size-4 animate-spin" aria-hidden /> Loading available times…
                  </p>
                )}
                {slotError && <p className="text-sm text-amber-700">{slotError}</p>}
                {slots && slots.length > 0 && (
                  <fieldset>
                    <legend className="mb-2 text-sm font-semibold">Available time slots</legend>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {slots.map((s) => (
                        <button
                          key={s.start}
                          type="button"
                          disabled={!s.available}
                          onClick={() => setSlot(s.start)}
                          aria-pressed={slot === s.start}
                          className={cn(
                            "rounded-xl border px-3 py-2 text-sm font-medium transition",
                            slot === s.start
                              ? "border-brand-blue bg-brand-blue text-white"
                              : "bg-white hover:border-brand-sky hover:bg-brand-ice",
                            !s.available && "cursor-not-allowed opacity-40 hover:bg-white",
                          )}
                        >
                          {formatTime(s.start)}
                          <span className="block text-[11px] font-normal opacity-80">
                            {s.available ? `${s.capacity - s.booked} left` : s.booked >= s.capacity ? "Full" : "Too soon"}
                          </span>
                        </button>
                      ))}
                    </div>
                  </fieldset>
                )}
              </div>
            </div>
          )}

          {/* STEP 4 — review & submit */}
          {step === 3 && (
            <form action={formAction} className="space-y-5">
              <h2 className="text-lg font-bold">4. Review and submit</h2>
              <input type="hidden" name="items" value={JSON.stringify(items)} />
              {isWalkIn && <input type="hidden" name="customerId" value={customerId} />}
              <input type="hidden" name="collectionMethod" value={collection} />
              <input type="hidden" name="releaseMethod" value={release} />
              <input type="hidden" name="deliveryAddress" value={needsAddress ? address : ""} />
              <input type="hidden" name="preferredSchedule" value={slot} />
              <input type="hidden" name="specialInstructions" value={instructions} />
              <input type="hidden" name="fragrancePreference" value={fragrance} />
              <input type="hidden" name="handlingNotes" value={handling} />
              <input type="hidden" name="estimatedBags" value={bags} />
              <input type="hidden" name="recipientName" value={release === "delivery" ? recipientName : ""} />
              <input type="hidden" name="recipientPhone" value={release === "delivery" ? recipientPhone : ""} />

              <div className="relative overflow-x-auto rounded-2xl border">
                <table className="w-full text-sm">
                  <thead className="bg-brand-ice/50 text-left text-xs text-muted-foreground uppercase">
                    <tr>
                      <th className="px-4 py-2">Service</th>
                      <th className="px-4 py-2">Estimate</th>
                      <th className="px-4 py-2 text-right">Est. price</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {estimate.rows.map(({ service, qty, amount }) => (
                      <tr key={service.id}>
                        <td className="px-4 py-2 font-medium">{service.name}</td>
                        <td className="px-4 py-2 text-muted-foreground">
                          {qty != null ? `${qty} ${PRICING_UNIT_LABELS[service.pricing_unit as PricingUnit].replace("per ", "")}` : "—"}
                        </td>
                        <td className="px-4 py-2 text-right">{amount == null ? "After inspection" : formatPeso(amount)}</td>
                      </tr>
                    ))}
                    {fee > 0 && (
                      <tr>
                        <td className="px-4 py-2 font-medium" colSpan={2}>
                          Pickup / delivery fee
                        </td>
                        <td className="px-4 py-2 text-right">{formatPeso(fee)}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <Summary label="Drop-off / pickup" value={collection === "pickup" ? "Shop picks up" : "Customer drops off"} />
                <Summary label="Return" value={release === "delivery" ? "Delivery" : "Collect at the shop"} />
                <Summary
                  label="Requested schedule"
                  value={slot ? `${new Date(slot).toLocaleDateString("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" })}, ${formatTime(slot)}` : "Not set"}
                />
                {needsAddress && <Summary label="Address" value={address} />}
                <Summary label="Bags" value={bags || "Not specified"} />
                <Summary label="Fragrance" value={fragrance ? FRAGRANCE_LABELS[fragrance as keyof typeof FRAGRANCE_LABELS] : "No preference"} />
                {instructions && <Summary label="Special instructions" value={instructions} wide />}
                {handling && <Summary label="Handling notes" value={handling} wide />}
              </dl>
              <p className="flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                This is an estimate. The final amount is based on the weight or quantity confirmed by our staff when your
                laundry is received{estimate.quoted ? ", and quoted items are priced after inspection" : ""}.
              </p>
              {state && !state.ok && <FormMessage ok={false} message={state.message} />}
              <div className="flex flex-wrap justify-between gap-3">
                <Button type="button" variant="outline" onClick={() => setStep(2)} disabled={submitting}>
                  <ArrowLeft aria-hidden /> Back
                </Button>
                <Button
                  type="submit"
                  size="lg"
                  disabled={submitting}
                  className="bg-gradient-to-r from-brand-blue to-brand-sky shadow-md shadow-brand-sky/30"
                >
                  {submitting ? (
                    <>
                      <LoaderCircle className="animate-spin" aria-hidden /> Submitting…
                    </>
                  ) : (
                    <>
                      <Check aria-hidden /> Submit order
                    </>
                  )}
                </Button>
              </div>
            </form>
          )}

          {step < 3 && (
            <div className="mt-6 space-y-3">
              {stepError && <FormMessage ok={false} message={stepError} />}
              <div className="flex flex-wrap justify-between gap-3">
                <Button type="button" variant="outline" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
                  <ArrowLeft aria-hidden /> Back
                </Button>
                <Button type="button" onClick={next}>
                  Continue <ArrowRight aria-hidden />
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Running summary */}
      <aside className="h-fit rounded-3xl bg-white p-5 shadow-sm lg:sticky lg:top-24" aria-label="Order summary">
        <h2 className="font-bold">Order summary</h2>
        {chosen.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">No services selected yet.</p>
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            {estimate.rows.map(({ service, amount }) => (
              <li key={service.id} className="flex justify-between gap-2">
                <span className="truncate">{service.name}</span>
                <span className="shrink-0 font-medium">{amount == null ? "TBD" : formatPeso(amount)}</span>
              </li>
            ))}
            {fee > 0 && (
              <li className="flex justify-between gap-2">
                <span>Pickup / delivery fee</span>
                <span className="font-medium">{formatPeso(fee)}</span>
              </li>
            )}
          </ul>
        )}
        <div className="mt-4 flex items-end justify-between border-t pt-4">
          <span className="text-sm text-muted-foreground">Estimated total</span>
          <span className="text-2xl font-extrabold text-brand-blue">{formatPeso(estimate.total)}</span>
        </div>
        {estimate.quoted && <p className="mt-1 text-xs text-muted-foreground">+ items priced after inspection</p>}
      </aside>
    </div>
  );
}

function ServicePicker({
  title,
  list,
  selected,
  onToggle,
  onChange,
}: {
  title: string;
  list: Service[];
  selected: Record<string, Line>;
  onToggle: (s: Service) => void;
  onChange: (id: string, line: Line) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-3 text-lg font-bold">{title}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {list.map((s) => {
          const line = selected[s.id];
          const qtyLabel = QTY_LABEL[s.pricing_unit as PricingUnit];
          return (
            <div
              key={s.id}
              className={cn(
                "rounded-2xl border p-4 transition",
                line ? "border-brand-sky bg-brand-ice/40 ring-2 ring-brand-sky/30" : "bg-white hover:border-brand-sky/60",
              )}
            >
              <label className="flex cursor-pointer gap-3">
                <input
                  type="checkbox"
                  checked={Boolean(line)}
                  onChange={() => onToggle(s)}
                  className="mt-1 size-4 accent-[var(--brand-blue)]"
                />
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-brand-blue shadow-sm">
                  <ServiceIcon name={s.icon} className="size-5" />
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold text-brand-navy">{s.name}</span>
                  <span className="block text-sm text-muted-foreground">{s.description}</span>
                  <span className="mt-1 block text-sm font-semibold text-brand-blue">
                    {s.pricing_unit === "quotation" || s.rate == null
                      ? "Price after inspection"
                      : `${formatPeso(s.rate)} ${s.pricing_unit === "flat" ? "" : PRICING_UNIT_LABELS[s.pricing_unit as PricingUnit]}`}
                    {Number(s.minimum_charge) > 0 && (
                      <span className="font-normal text-muted-foreground"> · min {formatPeso(s.minimum_charge)}</span>
                    )}
                  </span>
                  <span className="block text-xs text-muted-foreground">Ready in about {formatTurnaround(s.turnaround_hours)}</span>
                </span>
              </label>
              {line && qtyLabel && (
                <div className="mt-3 space-y-1.5 pl-7">
                  <Label htmlFor={`qty-${s.id}`}>{qtyLabel}</Label>
                  <Input
                    id={`qty-${s.id}`}
                    type="number"
                    min={0.1}
                    step={s.pricing_unit === "per_kg" ? 0.1 : 1}
                    inputMode="decimal"
                    value={line.qty}
                    onChange={(e) => onChange(s.id, { ...line, qty: e.target.value })}
                    className="h-10 max-w-40 bg-white"
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

function Choice({
  name,
  checked,
  onSelect,
  disabled,
  icon: Icon,
  title,
  text,
}: {
  name: string;
  checked: boolean;
  onSelect: () => void;
  disabled?: boolean;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  text: string;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition",
        checked ? "border-brand-sky bg-brand-ice/40 ring-2 ring-brand-sky/30" : "bg-white",
        disabled && "cursor-not-allowed opacity-50",
      )}
    >
      <input type="radio" name={name} checked={checked} onChange={onSelect} disabled={disabled} className="mt-1 accent-[var(--brand-blue)]" />
      <Icon className="mt-0.5 size-5 shrink-0 text-brand-blue" aria-hidden />
      <span>
        <span className="block font-semibold text-brand-navy">{title}</span>
        <span className="text-sm text-muted-foreground">{text}</span>
      </span>
    </label>
  );
}

function Summary({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={cn("rounded-xl bg-brand-ice/40 p-3", wide && "sm:col-span-2")}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium break-words text-brand-navy">{value}</dd>
    </div>
  );
}

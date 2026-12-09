"use client";

import { ActionForm, CheckboxField, Field } from "@/components/common/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { updateOperatingHours, updateShopSettings } from "@/lib/actions/settings";
import type { OperatingHours, ShopSettings } from "@/types";

function Group({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
      <legend className="sr-only">{title}</legend>
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        {description && <p className="text-muted-foreground text-sm">{description}</p>}
      </div>
      {children}
    </fieldset>
  );
}

export function ShopSettingsForm({ s }: { s: ShopSettings }) {
  return (
    <ActionForm action={updateShopSettings} className="space-y-6">
      <Group title="Shop information" description="Shown on the public website, receipts and tickets.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field name="shopName" label="Shop name" defaultValue={s.shop_name} required maxLength={80} />
          <Field name="tagline" label="Tagline" defaultValue={s.tagline} maxLength={160} />
          <Field as="textarea" name="aboutText" label="About the shop" defaultValue={s.about_text} maxLength={1500} className="sm:col-span-2" />
          <Field name="contactPhone" label="Contact number" type="tel" defaultValue={s.contact_phone} />
          <Field name="contactEmail" label="Contact email" type="email" defaultValue={s.contact_email} />
          <Field name="address" label="Address" defaultValue={s.address} maxLength={300} className="sm:col-span-2" />
          <Field name="facebookUrl" label="Facebook page (https://…)" type="url" defaultValue={s.facebook_url} />
          <Field name="instagramUrl" label="Instagram (https://…)" type="url" defaultValue={s.instagram_url} />
          <Field name="logoUrl" label="Logo image URL (https://…)" type="url" defaultValue={s.logo_url} className="sm:col-span-2" hint="Leave empty to use the built-in logo." />
        </div>
        <CheckboxField
          name="contactIsSample"
          label="These are sample contact details"
          defaultChecked={s.contact_is_sample}
          hint="While ticked, the website labels the contact details as sample information. Untick after entering the real ones."
        />
      </Group>

      <Group title="Booking rules" description="Used by the order form and checked again by the database.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field name="minLeadHours" label="Minimum notice (hours)" type="number" min="0" max="168" defaultValue={s.min_lead_hours} />
          <Field name="bookingDaysAhead" label="Book up to (days ahead)" type="number" min="1" max="60" defaultValue={s.booking_days_ahead} />
          <Field
            as="select"
            name="slotMinutes"
            label="Time slot length"
            defaultValue={String(s.slot_minutes)}
            options={[30, 60, 90, 120].map((m) => ({ value: String(m), label: `${m} minutes` }))}
          />
          <Field name="maxOrdersPerSlot" label="Orders per slot" type="number" min="1" max="100" defaultValue={s.max_orders_per_slot} />
        </div>
        <p className="text-muted-foreground text-xs">Minimum charges are set per service under Services and prices.</p>
      </Group>

      <Group title="Pickup and delivery" description="Turn these on only if the shop really offers them. In-store drop-off and pickup always work.">
        <div className="grid gap-3 sm:grid-cols-2">
          <CheckboxField name="pickupEnabled" label="Offer pickup from the customer" defaultChecked={s.pickup_enabled} />
          <CheckboxField name="deliveryEnabled" label="Offer delivery to the customer" defaultChecked={s.delivery_enabled} />
        </div>
        <Field name="deliveryFee" label="Pickup / delivery fee (₱ per order)" type="number" step="0.01" min="0" defaultValue={s.delivery_fee} className="max-w-xs" />
      </Group>

      <Group title="Notifications" description="In-app notifications to customers. No SMS or email is sent by this system.">
        <div className="grid gap-3 sm:grid-cols-2">
          <CheckboxField name="notifyProcessingUpdates" label="Notify customers of each processing step" defaultChecked={s.notify_processing_updates} />
          <CheckboxField name="notifyPaymentUpdates" label="Notify customers about payments" defaultChecked={s.notify_payment_updates} />
        </div>
        <p className="text-muted-foreground text-xs">Status changes (accepted, ready, released, cancelled) are always notified.</p>
      </Group>

      <SubmitButton>Save settings</SubmitButton>
    </ActionForm>
  );
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function HoursForm({ hours }: { hours: OperatingHours[] }) {
  return (
    <ActionForm action={updateOperatingHours} className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
      <div>
        <h2 className="text-lg font-semibold">Operating hours</h2>
        <p className="text-muted-foreground text-sm">Customers can only book time slots inside these hours (Philippine time).</p>
      </div>
      <div className="divide-y">
        {DAYS.map((name, day) => {
          const h = hours.find((x) => x.day_of_week === day);
          return (
            <div key={day} className="grid grid-cols-2 items-center gap-x-3 gap-y-2 py-3">
              <span className="font-medium">{name}</span>
              <label className="flex items-center justify-end gap-2 text-sm">
                <input type="checkbox" name={`closed:${day}`} defaultChecked={h?.is_closed ?? false} className="size-4" /> Closed
              </label>
              <label className="text-muted-foreground flex items-center gap-2 text-xs">
                Opens
                <Input type="time" name={`opens:${day}`} defaultValue={h?.opens_at?.slice(0, 5) ?? "08:00"} className="h-10 min-w-0 bg-white" />
              </label>
              <label className="text-muted-foreground flex items-center gap-2 text-xs">
                Closes
                <Input type="time" name={`closes:${day}`} defaultValue={h?.closes_at?.slice(0, 5) ?? "18:00"} className="h-10 min-w-0 bg-white" />
              </label>
            </div>
          );
        })}
      </div>
      <SubmitButton>Save hours</SubmitButton>
    </ActionForm>
  );
}

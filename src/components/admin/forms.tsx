"use client";

import { Pencil, Plus, UserPlus } from "lucide-react";
import { CheckboxField, Field } from "@/components/common/action-form";
import { FormDialog } from "@/components/common/form-dialog";
import { Button } from "@/components/ui/button";
import { createService, updateService } from "@/lib/actions/services";
import { createAccount, updateUserProfile } from "@/lib/actions/users";
import { PRICING_UNIT_LABELS, PRICING_UNITS, SERVICE_ICONS, type Service } from "@/types";

function ServiceFields({ service }: { service?: Service }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field name="name" label="Service name" defaultValue={service?.name} required maxLength={80} className="sm:col-span-2" />
      <Field as="textarea" name="description" label="Description" defaultValue={service?.description} maxLength={500} className="sm:col-span-2" />
      <Field
        as="select"
        name="category"
        label="Type"
        defaultValue={service?.category ?? "main"}
        options={[
          { value: "main", label: "Main service" },
          { value: "add_on", label: "Add-on" },
        ]}
      />
      <Field
        as="select"
        name="pricingUnit"
        label="Pricing method"
        defaultValue={service?.pricing_unit ?? "per_kg"}
        options={PRICING_UNITS.map((u) => ({ value: u, label: PRICING_UNIT_LABELS[u] }))}
      />
      <Field name="rate" label="Rate (₱)" type="number" step="0.01" min="0" defaultValue={service?.rate} hint="Leave empty for quotation services." />
      <Field name="minimumCharge" label="Minimum charge (₱)" type="number" step="0.01" min="0" defaultValue={service?.minimum_charge ?? 0} />
      <Field name="turnaroundHours" label="Turnaround (hours)" type="number" min="1" max="720" step="1" defaultValue={service?.turnaround_hours ?? 24} required />
      <Field as="select" name="icon" label="Icon" defaultValue={service?.icon ?? "shirt"} options={SERVICE_ICONS.map((i) => ({ value: i, label: i }))} />
      <div className="sm:col-span-2">
        <CheckboxField name="isActive" label="Available to customers" defaultChecked={service?.is_active ?? true} />
      </div>
      {service && (
        <p className="text-muted-foreground text-xs sm:col-span-2">
          Price changes apply to new orders only. Existing orders keep the rate they were placed with.
        </p>
      )}
    </div>
  );
}

export function NewServiceButton() {
  return (
    <FormDialog
      action={createService}
      title="Add a service"
      submitLabel="Create service"
      wide
      trigger={
        <Button>
          <Plus aria-hidden /> Add service
        </Button>
      }
    >
      <ServiceFields />
    </FormDialog>
  );
}

export function EditServiceButton({ service }: { service: Service }) {
  return (
    <FormDialog
      action={updateService}
      hidden={{ serviceId: service.id }}
      title={`Edit ${service.name}`}
      submitLabel="Save changes"
      wide
      trigger={
        <Button size="sm" variant="outline">
          <Pencil aria-hidden /> Edit
        </Button>
      }
    >
      <ServiceFields service={service} />
    </FormDialog>
  );
}

export function NewAccountButton({ role, label }: { role: "customer" | "staff"; label: string }) {
  return (
    <FormDialog
      action={createAccount}
      title={label}
      description="The person receives a confirmation email from Supabase (if email confirmation is on) and should change this temporary password after signing in."
      submitLabel="Create account"
      trigger={
        <Button>
          <UserPlus aria-hidden /> {label}
        </Button>
      }
    >
      <Field name="fullName" label="Full name" required maxLength={120} />
      <Field name="email" label="Email" type="email" required autoComplete="off" />
      <Field name="phone" label="Mobile number (optional)" type="tel" placeholder="09XX XXX XXXX" />
      {role === "staff" ? (
        <Field
          as="select"
          name="role"
          label="Role"
          defaultValue="staff"
          options={[
            { value: "staff", label: "Staff" },
            { value: "admin", label: "Administrator" },
          ]}
        />
      ) : (
        <input type="hidden" name="role" value="customer" />
      )}
      <Field name="password" label="Temporary password" type="password" required autoComplete="new-password" hint="At least 8 characters with letters and numbers." />
    </FormDialog>
  );
}

export function EditProfileButton({
  user,
}: {
  user: { id: string; full_name: string; phone: string | null; address: string | null };
}) {
  return (
    <FormDialog
      action={updateUserProfile}
      hidden={{ userId: user.id }}
      title={`Edit ${user.full_name}`}
      submitLabel="Save"
      trigger={
        <Button size="sm" variant="outline">
          <Pencil aria-hidden /> Edit
        </Button>
      }
    >
      <Field name="fullName" label="Full name" defaultValue={user.full_name} required />
      <Field name="phone" label="Mobile number" type="tel" defaultValue={user.phone} />
      <Field as="textarea" name="address" label="Address" defaultValue={user.address} maxLength={300} />
    </FormDialog>
  );
}

"use client";

import { useActionState } from "react";
import { FormField } from "@/components/forms/form-field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { updateProfile } from "./actions";
import type { ActionResult, Profile } from "@/types";

const initialState: ActionResult = { ok: false };

export function ProfileForm({ profile }: { profile: Profile }) {
  const [state, formAction] = useActionState(updateProfile, initialState);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <FormMessage ok={state.ok} message={state.message} />
      <FormField
        label="Full name"
        name="fullName"
        defaultValue={profile.full_name}
        autoComplete="name"
        required
        errors={state.fieldErrors?.fullName}
      />
      <FormField
        label="Mobile number"
        name="phone"
        type="tel"
        defaultValue={profile.phone ?? ""}
        autoComplete="tel"
        errors={state.fieldErrors?.phone}
      />
      <FormField
        label="Address"
        name="address"
        defaultValue={profile.address ?? ""}
        autoComplete="street-address"
        hint="Used as the default address for pickup and delivery orders."
        errors={state.fieldErrors?.address}
      />
      <SubmitButton pendingText="Saving…">Save changes</SubmitButton>
    </form>
  );
}

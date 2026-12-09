"use client";

import { useActionState } from "react";
import { FormField } from "@/components/forms/form-field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { register } from "../actions";
import type { ActionResult } from "@/types";

const initialState: ActionResult = { ok: false };

export function RegisterForm() {
  const [state, formAction] = useActionState(register, initialState);

  if (state.ok) return <FormMessage ok message={state.message} />;

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <FormMessage ok={state.ok} message={state.message} />
      <FormField
        label="Full name"
        name="fullName"
        defaultValue={state.values?.fullName}
        autoComplete="name"
        placeholder="Juan Dela Cruz"
        required
        errors={state.fieldErrors?.fullName}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Email"
          name="email"
        defaultValue={state.values?.email}
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          required
          errors={state.fieldErrors?.email}
        />
        <FormField
          label="Mobile number"
          name="phone"
        defaultValue={state.values?.phone}
          type="tel"
          autoComplete="tel"
          placeholder="0917 123 4567"
          required
          errors={state.fieldErrors?.phone}
        />
      </div>
      <FormField
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        hint="At least 8 characters with a letter and a number."
        required
        errors={state.fieldErrors?.password}
      />
      <FormField
        label="Confirm password"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        required
        errors={state.fieldErrors?.confirmPassword}
      />
      <SubmitButton className="w-full" pendingText="Creating account…">
        Create customer account
      </SubmitButton>
    </form>
  );
}

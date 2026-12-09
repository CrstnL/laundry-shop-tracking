"use client";

import { ActionForm, Field } from "@/components/common/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { changePassword } from "./actions";

export function PasswordForm() {
  return (
    <ActionForm action={changePassword} resetOnSuccess>
      <Field name="currentPassword" label="Current password" type="password" autoComplete="current-password" />
      <Field
        name="password"
        label="New password"
        type="password"
        autoComplete="new-password"
        hint="At least 8 characters with a letter and a number."
      />
      <Field name="confirmPassword" label="Confirm new password" type="password" autoComplete="new-password" />
      <SubmitButton pendingText="Saving…">Change password</SubmitButton>
    </ActionForm>
  );
}

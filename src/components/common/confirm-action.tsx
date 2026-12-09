"use client";

import { useActionState, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { useFormStatus } from "react-dom";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormMessage } from "@/components/forms/form-message";
import type { ActionResult } from "@/types";
import { toast } from "@/components/common/toaster";

type Action = (
  prev: ActionResult | null,
  formData: FormData,
) => Promise<ActionResult>;

/**
 * Button → confirmation dialog → Server Action.
 * Used for important or destructive steps (cancel, reject, delete, deactivate).
 * Optionally asks for a reason, which the database requires for cancel/hold.
 */
export function ConfirmAction({
  action,
  trigger,
  title,
  description,
  confirmLabel = "Confirm",
  destructive = false,
  hidden = {},
  reason,
}: {
  action: Action;
  trigger: React.ReactNode;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  hidden?: Record<string, string>;
  reason?: {
    name?: string;
    label: string;
    required?: boolean;
    placeholder?: string;
  };
}) {
  const [open, setOpen] = useState(false);
  // Close the dialog as soon as the server reports success.
  const [state, formAction] = useActionState(
    async (prev: ActionResult | null, formData: FormData) => {
      const result = await action(prev, formData);
      if (result.ok) {
        setOpen(false);
        toast(result.message);
      }
      return result;
    },
    null,
  );

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <form action={formAction} className="space-y-4">
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
          </AlertDialogHeader>
          {Object.entries(hidden).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          {reason && (
            <div className="space-y-1.5">
              <Label htmlFor="confirm-reason">{reason.label}</Label>
              <Textarea
                id="confirm-reason"
                name={reason.name ?? "reason"}
                required={reason.required}
                placeholder={reason.placeholder}
                maxLength={500}
                className="bg-white"
              />
            </div>
          )}
          {state && !state.ok && (
            <FormMessage ok={false} message={state.message} />
          )}
          <AlertDialogFooter>
            <AlertDialogCancel type="button">Back</AlertDialogCancel>
            <ConfirmButton destructive={destructive}>
              {confirmLabel}
            </ConfirmButton>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function ConfirmButton({
  children,
  destructive,
}: {
  children: React.ReactNode;
  destructive: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant={destructive ? "destructive" : "default"}
      disabled={pending}
    >
      {pending && <LoaderCircle className="animate-spin" aria-hidden />}
      {children}
    </Button>
  );
}

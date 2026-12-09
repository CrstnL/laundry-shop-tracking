"use client";

import { useState } from "react";
import { ActionForm } from "@/components/common/action-form";
import { toast } from "@/components/common/toaster";
import { SubmitButton } from "@/components/forms/submit-button";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { ActionResult } from "@/types";

type Action = (prev: ActionResult | null, formData: FormData) => Promise<ActionResult>;

/** A button that opens a dialog containing a server-action form. Closes on success. */
export function FormDialog({
  action,
  trigger,
  title,
  description,
  submitLabel,
  hidden = {},
  children,
  wide,
}: {
  action: Action;
  trigger: React.ReactNode;
  title: string;
  description?: string;
  submitLabel: string;
  hidden?: Record<string, string>;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent
        className={
          wide
            ? "max-h-[90vh] overflow-y-auto sm:max-w-2xl"
            : "max-h-[90vh] overflow-y-auto"
        }
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <ActionForm
          action={async (prev, fd) => {
            const r = await action(prev, fd);
            if (r.ok) toast(r.message);
            return r;
          }}
          onSuccess={() => setOpen(false)}
        >
          {Object.entries(hidden).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          {children}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Close
            </Button>
            <SubmitButton className="h-9 px-4 text-sm">
              {submitLabel}
            </SubmitButton>
          </div>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}


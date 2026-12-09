"use client";

import { useActionState } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/types";
import { toast } from "@/components/common/toaster";

type Action = (
  prev: ActionResult | null,
  formData: FormData,
) => Promise<ActionResult>;

/**
 * A one-button form for small, safe actions (mark as read, verify, activate).
 * Errors from the server are shown next to the button instead of being hidden.
 */
export function InlineAction({
  action,
  hidden,
  children,
  variant = "outline",
  size = "sm",
  className,
  title,
}: {
  action: Action;
  hidden: Record<string, string>;
  children: React.ReactNode;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  className?: string;
  title?: string;
}) {
  const [state, formAction, pending] = useActionState(
    async (prev: ActionResult | null, fd: FormData) => {
      const r = await action(prev, fd);
      if (r.ok) toast(r.message);
      return r;
    },
    null,
  );
  return (
    <form
      action={formAction}
      className="inline-flex flex-col items-start gap-1"
    >
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <Button
        type="submit"
        variant={variant}
        size={size}
        disabled={pending}
        className={className}
        title={title}
      >
        {pending && <LoaderCircle className="animate-spin" aria-hidden />}
        {children}
      </Button>
      {state && !state.ok && (
        <span role="alert" className="text-destructive text-xs">
          {state.message}
        </span>
      )}
    </form>
  );
}

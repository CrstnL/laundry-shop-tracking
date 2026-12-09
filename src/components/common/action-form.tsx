"use client";

import {
  createContext,
  useActionState,
  useContext,
  useEffect,
  useRef,
} from "react";
import { FormMessage } from "@/components/forms/form-message";
import { toast } from "@/components/common/toaster";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@/types";

type Action = (
  prev: ActionResult | null,
  formData: FormData,
) => Promise<ActionResult>;

const FormStateContext = createContext<ActionResult | null>(null);

/**
 * A <form> that runs a Server Action and shows its result.
 * - The success / error message appears at the top of the form.
 * - <Field> components inside it show their own validation errors and keep
 *   what the user typed when the server rejects the form.
 * - The action runs on the server, where Supabase RLS checks the user again.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  onSuccess,
  toastOnSuccess = false,
}: {
  action: Action;
  children: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  onSuccess?: () => void;
  /** Also show the success message as a toast (for forms that disappear after success). */
  toastOnSuccess?: boolean;
}) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) {
      if (resetOnSuccess) ref.current?.reset();
      if (toastOnSuccess) toast(state.message);
      onSuccess?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once per new result
  }, [state]);

  return (
    <FormStateContext.Provider value={state}>
      <form
        ref={ref}
        action={formAction}
        className={cn("space-y-4", className)}
        noValidate
      >
        <FormMessage ok={state?.ok} message={state?.message} />
        {children}
      </form>
    </FormStateContext.Provider>
  );
}

export function useFormResult() {
  return useContext(FormStateContext);
}

type Option = { value: string; label: string };

type FieldProps = {
  name: string;
  label: string;
  hint?: string;
  className?: string;
  defaultValue?: string | number | null;
} & (
  | ({ as?: "input" } & Omit<
      React.ComponentProps<"input">,
      "name" | "defaultValue"
    >)
  | ({ as: "textarea" } & Omit<
      React.ComponentProps<"textarea">,
      "name" | "defaultValue"
    >)
  | ({ as: "select"; options: Option[]; placeholder?: string } & Omit<
      React.ComponentProps<"select">,
      "name" | "defaultValue"
    >)
);

/** Label + control + error message, connected to the surrounding <ActionForm>. */
export function Field(props: FieldProps) {
  const state = useFormResult();
  const { name, label, hint, className, defaultValue } = props;
  const errors = state?.fieldErrors?.[name];
  // After a failed submit, show what the user typed instead of the old value.
  const value =
    state && !state.ok && state.values && name in state.values
      ? state.values[name]
      : (defaultValue ?? "");
  const id = `f-${name}`;
  const describedBy = errors?.length
    ? `${id}-error`
    : hint
      ? `${id}-hint`
      : undefined;
  const common = {
    id,
    name,
    "aria-invalid": errors?.length ? true : undefined,
    "aria-describedby": describedBy,
    defaultValue: String(value),
  };
  // A new key re-mounts the control so a changed default value is shown.
  const key = `${name}:${String(value)}`;

  // Everything except our own props is passed through to the HTML control.
  const rest: Record<string, unknown> = { ...props };
  for (const k of [
    "as",
    "name",
    "label",
    "hint",
    "className",
    "defaultValue",
    "options",
  ])
    delete rest[k];
  if (props.as === "select") delete rest.placeholder;

  let control: React.ReactNode;
  if (props.as === "textarea") {
    control = (
      <Textarea key={key} {...common} className="min-h-24 bg-white" {...rest} />
    );
  } else if (props.as === "select") {
    control = (
      <NativeSelect key={key} {...common} {...rest}>
        {props.placeholder !== undefined && (
          <option value="">{props.placeholder}</option>
        )}
        {props.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </NativeSelect>
    );
  } else {
    control = (
      <Input key={key} {...common} className="h-11 bg-white" {...rest} />
    );
  }

  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {control}
      {errors?.length ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {errors[0]}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Checkbox that submits "on" when ticked (read with formData.get(name) === "on"). */
export function CheckboxField({
  name,
  label,
  defaultChecked,
  hint,
}: {
  name: string;
  label: string;
  defaultChecked?: boolean;
  hint?: string;
}) {
  const state = useFormResult();
  const checked =
    state && !state.ok && state.values
      ? state.values[name] === "on"
      : Boolean(defaultChecked);
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border bg-white p-3 text-sm has-[:checked]:border-brand-sky has-[:checked]:bg-brand-ice/50">
      <input
        key={`${name}:${checked}`}
        type="checkbox"
        name={name}
        defaultChecked={checked}
        className="mt-0.5 size-4 accent-[var(--brand-blue)]"
      />
      <span>
        <span className="font-medium text-brand-navy">{label}</span>
        {hint && (
          <span className="block text-xs text-muted-foreground">{hint}</span>
        )}
      </span>
    </label>
  );
}

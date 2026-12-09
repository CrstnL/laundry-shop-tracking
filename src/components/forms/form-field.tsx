import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type FormFieldProps = React.ComponentProps<typeof Input> & {
  label: string;
  name: string;
  errors?: string[];
  hint?: string;
};

/** Label + input + validation message, wired for accessibility (aria-invalid / aria-describedby). */
export function FormField({ label, name, errors, hint, id, ...inputProps }: FormFieldProps) {
  const inputId = id ?? name;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const hasError = Boolean(errors?.length);

  return (
    <div className="space-y-1.5">
      <Label htmlFor={inputId}>{label}</Label>
      <Input
        // React 19 clears a form after a Server Action finishes; changing the key
        // re-mounts the input so the value echoed back by the action is shown again.
        key={String(inputProps.defaultValue ?? "")}
        id={inputId}
        name={name}
        aria-invalid={hasError || undefined}
        aria-describedby={hasError ? errorId : hint ? hintId : undefined}
        className="h-11 bg-white"
        {...inputProps}
      />
      {hasError ? (
        <p id={errorId} className="text-sm text-destructive">
          {errors![0]}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

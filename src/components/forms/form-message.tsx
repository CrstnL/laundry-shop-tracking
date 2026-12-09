import { CircleAlert, CircleCheck } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

/** Success or error banner shown at the top of a form. */
export function FormMessage({ ok, message }: { ok?: boolean; message?: string }) {
  if (!message) return null;
  return (
    <Alert
      variant={ok ? "default" : "destructive"}
      className={ok ? "border-brand-teal/30 bg-brand-cyan/60 text-brand-navy" : "bg-red-50"}
      role={ok ? "status" : "alert"}
    >
      {ok ? <CircleCheck aria-hidden /> : <CircleAlert aria-hidden />}
      <AlertDescription className={ok ? "text-brand-navy" : undefined}>{message}</AlertDescription>
    </Alert>
  );
}

import { Check, Circle, LoaderCircle } from "lucide-react";
import { cn, formatDateTime } from "@/lib/utils";
import type { TimelineStep } from "@/lib/order-timeline";

/** Vertical progress timeline. Every "done" step shows the time it was recorded in the database. */
export function OrderTimeline({ steps }: { steps: TimelineStep[] }) {
  return (
    <ol className="relative space-y-0">
      {steps.map((step, i) => {
        const last = i === steps.length - 1;
        return (
          <li key={step.key} className="relative flex gap-4 pb-6 last:pb-0">
            {!last && (
              <span
                aria-hidden
                className={cn(
                  "absolute top-9 left-[17px] h-[calc(100%-2.25rem)] w-0.5",
                  step.state === "done" ? "bg-brand-sky" : "bg-border",
                )}
              />
            )}
            <span
              className={cn(
                "relative z-10 grid size-9 shrink-0 place-items-center rounded-full ring-4 ring-white",
                step.state === "done" && "bg-gradient-to-br from-brand-sky to-brand-blue text-white",
                step.state === "current" && "bg-brand-cyan text-brand-teal",
                step.state === "upcoming" && "bg-muted text-muted-foreground",
              )}
            >
              {step.state === "done" ? (
                <Check className="size-4" aria-hidden />
              ) : step.state === "current" ? (
                <LoaderCircle className="size-4 animate-spin [animation-duration:2.5s]" aria-hidden />
              ) : (
                <Circle className="size-3" aria-hidden />
              )}
            </span>
            <div className="min-w-0 pt-1.5">
              <p
                className={cn(
                  "font-semibold",
                  step.state === "upcoming" ? "text-muted-foreground" : "text-brand-navy",
                )}
              >
                {step.label}
                <span className="sr-only">
                  {step.state === "done" ? " (completed)" : step.state === "current" ? " (in progress)" : " (not yet)"}
                </span>
              </p>
              {step.at && <p className="text-xs text-muted-foreground">{formatDateTime(step.at)}</p>}
              {step.state === "current" && !step.at && <p className="text-xs text-brand-teal">Up next</p>}
              {step.note && step.state === "done" && <p className="mt-0.5 text-sm text-muted-foreground">{step.note}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

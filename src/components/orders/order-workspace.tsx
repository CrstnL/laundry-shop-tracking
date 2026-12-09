import Link from "next/link";
import { ClipboardCheck, Printer, Route, Scale, ShieldCheck, Trash2, UserCheck, WashingMachine } from "lucide-react";
import { ConfirmAction } from "@/components/common/confirm-action";
import { InlineAction } from "@/components/common/inline-action";
import {
  AddIntakeButton,
  AddLineButton,
  AssignForm,
  EditIntakeButtons,
  OrderDetailsButton,
  PaymentButtons,
  ProcessingStepForm,
  QualityCheckForm,
  QuantitiesButton,
  RemoveLineButton,
  StatusControls,
} from "@/components/orders/manage";
import { OrderLines, OrderOverview, PaymentHistory, Section, StatusHistory } from "@/components/orders/order-sections";
import { OrderTimeline } from "@/components/orders/order-timeline";
import { Button } from "@/components/ui/button";
import { endAssignment, deleteCancelledOrder } from "@/lib/actions/orders";
import { setPaymentVerification } from "@/lib/actions/payments";
import type { OrderDetail, getOrderWorkData } from "@/lib/data/orders";
import { pausedFrom } from "@/lib/data/orders";
import { buildTimeline } from "@/lib/order-timeline";
import { formatDateTime } from "@/lib/utils";
import {
  ASSIGNMENT_TASK_LABELS,
  PROCESSING_STAGE_LABELS,
  type AssignmentTask,
  type OrderStatus,
  type ProcessingStage,
} from "@/types";

type Work = Awaited<ReturnType<typeof getOrderWorkData>>;

const LINES_EDITABLE: OrderStatus[] = ["submitted", "accepted", "received", "inspected"];
const INTAKE_EDITABLE: OrderStatus[] = ["accepted", "received", "inspected", "processing", "on_hold"];
const PROCESSING: OrderStatus[] = ["inspected", "processing"];

/**
 * The working view of one order for staff and admins. Every button calls a
 * Server Action; the database (RLS + triggers) decides again whether the
 * change is allowed, so hiding a button is a convenience, not the security.
 */
export function OrderWorkspace({
  detail,
  work,
  role,
  services = [],
  staff = [],
}: {
  detail: OrderDetail;
  work: Work;
  role: "staff" | "admin";
  services?: { id: string; name: string }[];
  staff?: { id: string; full_name: string; active_orders?: number }[];
}) {
  const { order } = detail;
  const status = order.status as OrderStatus;
  const isAdmin = role === "admin";
  const doneStages = detail.updates.map((u) => u.stage);
  const balance = Number(detail.financials?.balance ?? 0);
  const activeAssignments = work.assignments.filter((a) => a.is_active);

  return (
    <div className="space-y-6">
      <Section
        title="Next action"
        icon={Route}
        actions={
          <Button asChild size="sm" variant="outline">
            <Link href={`/print/ticket/${order.id}`} target="_blank">
              <Printer aria-hidden /> Ticket and labels
            </Link>
          </Button>
        }
      >
        <div className="space-y-3">
          <StatusControls orderId={order.id} status={status} role={role} resumeTo={pausedFrom(detail.logs) as OrderStatus | null}
            releaseMethod={order.release_method}
          />
          {status === "quality_check" && (
            <p className="text-muted-foreground text-sm">Complete the quality-check checklist below to mark the order ready.</p>
          )}
          {["released", "cancelled"].includes(status) && (
            <p className="text-muted-foreground text-sm">This order is closed. No further status changes are possible.</p>
          )}
          {isAdmin && status === "cancelled" && detail.payments.length === 0 && (
            <ConfirmAction
              action={deleteCancelledOrder}
              hidden={{ orderId: order.id }}
              destructive
              title="Delete this cancelled order permanently?"
              description="Only cancelled orders with no payments can be deleted. Its history is removed too."
              confirmLabel="Delete permanently"
              trigger={
                <Button variant="ghost" size="sm" className="text-destructive">
                  <Trash2 aria-hidden /> Delete order
                </Button>
              }
            />
          )}
        </div>
      </Section>

      <div className="grid gap-6 xl:grid-cols-2">
        <div className="space-y-6">
          <OrderOverview detail={detail} showCustomer />
          {isAdmin && (
            <div className="-mt-3 flex justify-end">
              <OrderDetailsButton
                order={{
                  ...order,
                  discount_amount: Number(order.discount_amount),
                  delivery_fee: Number(order.delivery_fee),
                }}
              />
            </div>
          )}
          <OrderLines
            detail={detail}
            actions={
              <div className="flex flex-wrap justify-end gap-2">
                {!["released", "cancelled"].includes(status) && (
                  <QuantitiesButton orderId={order.id} lines={detail.lines} canPrice={isAdmin} />
                )}
                {isAdmin && LINES_EDITABLE.includes(status) && <AddLineButton orderId={order.id} services={services} />}
              </div>
            }
          />
          {isAdmin && LINES_EDITABLE.includes(status) && detail.lines.length > 1 && (
            <div className="-mt-3 flex flex-wrap justify-end gap-1 text-xs">
              {detail.lines.map((l) => (
                <span key={l.id} className="text-muted-foreground inline-flex items-center">
                  {l.service?.name}
                  <RemoveLineButton lineId={l.id} name={l.service?.name ?? "service"} />
                </span>
              ))}
            </div>
          )}
          {isAdmin && (
            <PaymentHistory
              detail={detail}
              actions={
                status !== "cancelled" || detail.payments.length > 0 ? (
                  <PaymentButtons orderId={order.id} balance={balance} canRefund={detail.payments.some((p) => p.status === "verified")} />
                ) : undefined
              }
              rowActions={(p) =>
                p.status === "pending" ? (
                  <>
                    <InlineAction action={setPaymentVerification} hidden={{ paymentId: p.id, decision: "verified" }} variant="default">
                      Verify
                    </InlineAction>
                    <ConfirmAction
                      action={setPaymentVerification}
                      hidden={{ paymentId: p.id, decision: "rejected" }}
                      destructive
                      title="Reject this payment?"
                      description="Use this when the transfer cannot be found in the shop's account."
                      confirmLabel="Reject payment"
                      reason={{ label: "Reason", required: true }}
                      trigger={
                        <Button size="sm" variant="outline" className="text-destructive">
                          Reject
                        </Button>
                      }
                    />
                  </>
                ) : null
              }
            />
          )}
        </div>

        <div className="space-y-6">
          <Section
            title="Reception and inspection"
            icon={Scale}
            actions={
              INTAKE_EDITABLE.includes(status) ? (
                <AddIntakeButton orderId={order.id} nextLabel={`B${detail.intakes.length + 1}`} />
              ) : undefined
            }
          >
            {detail.intakes.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                {status === "submitted" ? "Accept the order first, then record each bag received." : "No bags recorded yet."}
              </p>
            ) : (
              <ul className="divide-y">
                {detail.intakes.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium">
                        Bag {i.bag_label} · {i.weight_kg} kg{i.item_count ? ` · ${i.item_count} pcs` : ""}
                      </p>
                      <p className="text-muted-foreground text-xs">Received {formatDateTime(i.received_at)}</p>
                      {i.inspection_notes && <p className="text-xs">Inspection: {i.inspection_notes}</p>}
                      {i.damage_notes && <p className="text-destructive text-xs">Stains / damage: {i.damage_notes}</p>}
                    </div>
                    {INTAKE_EDITABLE.includes(status) && <EditIntakeButtons orderId={order.id} intake={i} />}
                  </li>
                ))}
              </ul>
            )}
            {work.revisions.length > 0 && (
              <details className="mt-3 rounded-xl border p-3 text-sm">
                <summary className="cursor-pointer font-medium">Correction history ({work.revisions.length})</summary>
                <ul className="mt-2 space-y-2">
                  {work.revisions.map((r) => {
                    const v = r.previous_values as Record<string, unknown>;
                    return (
                      <li key={r.id} className="text-xs">
                        <span className="font-medium">{r.action === "deleted" ? "Deleted" : "Edited"}</span> by{" "}
                        {r.editor?.full_name ?? "unknown"} · {formatDateTime(r.changed_at)}
                        <span className="text-muted-foreground block">
                          Before: bag {String(v.bag_label ?? "—")}, {String(v.weight_kg ?? "—")} kg, {String(v.item_count ?? 0)} pcs
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </details>
            )}
          </Section>

          <Section title="Processing steps" icon={WashingMachine}>
            {detail.updates.length > 0 && (
              <ul className="mb-4 space-y-2">
                {detail.updates.map((u) => (
                  <li key={u.id} className="text-sm">
                    <span className="font-medium">{PROCESSING_STAGE_LABELS[u.stage as ProcessingStage]}</span>
                    <span className="text-muted-foreground text-xs">
                      {" "}
                      · {u.actor?.full_name} · {formatDateTime(u.created_at)}
                    </span>
                    {u.notes && <p className="text-muted-foreground text-xs">{u.notes}</p>}
                  </li>
                ))}
              </ul>
            )}
            {PROCESSING.includes(status) ? (
              <ProcessingStepForm orderId={order.id} done={doneStages} />
            ) : (
              detail.updates.length === 0 && (
                <p className="text-muted-foreground text-sm">Steps can be recorded once the order is inspected or in processing.</p>
              )
            )}
          </Section>

          <Section title="Quality check" icon={ShieldCheck}>
            {work.checks.length > 0 && (
              <ul className="mb-4 space-y-2">
                {work.checks.map((c) => (
                  <li key={c.id} className="text-sm">
                    <span className={c.passed ? "font-medium text-emerald-700" : "text-destructive font-medium"}>
                      {c.passed ? "Passed" : "Issues found"}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {" "}
                      · {c.checker?.full_name} · {formatDateTime(c.created_at)}
                    </span>
                    {c.issues && <p className="text-xs">{c.issues}</p>}
                  </li>
                ))}
              </ul>
            )}
            {status === "quality_check" ? (
              <QualityCheckForm orderId={order.id} />
            ) : (
              work.checks.length === 0 && (
                <p className="text-muted-foreground flex items-center gap-2 text-sm">
                  <ClipboardCheck className="size-4" /> Available when the order reaches quality check.
                </p>
              )
            )}
          </Section>

          <Section title="Assigned staff" icon={UserCheck}>
            {activeAssignments.length === 0 ? (
              <p className="text-muted-foreground mb-3 text-sm">No one is assigned yet.</p>
            ) : (
              <ul className="mb-4 divide-y">
                {activeAssignments.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <div>
                      <p className="font-medium">{a.staff?.full_name}</p>
                      <p className="text-muted-foreground text-xs">
                        {ASSIGNMENT_TASK_LABELS[a.task as AssignmentTask]} · since {formatDateTime(a.assigned_at)}
                        {a.notes ? ` · ${a.notes}` : ""}
                      </p>
                    </div>
                    {isAdmin && (
                      <InlineAction action={endAssignment} hidden={{ assignmentId: a.id }} variant="ghost">
                        End
                      </InlineAction>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {isAdmin && !["released", "cancelled"].includes(status) && <AssignForm orderId={order.id} staff={staff} />}
          </Section>

          <Section title="Tracking (as the customer sees it)" icon={Route}>
            <OrderTimeline steps={buildTimeline(detail)} />
          </Section>
          <StatusHistory detail={detail} />
        </div>
      </div>
    </div>
  );
}

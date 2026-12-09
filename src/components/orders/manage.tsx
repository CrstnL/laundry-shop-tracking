"use client";

import { useState } from "react";
import {
  Ban,
  CirclePlay,
  PauseCircle,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import {
  ActionForm,
  CheckboxField,
  Field,
} from "@/components/common/action-form";
import { ConfirmAction } from "@/components/common/confirm-action";
import { toast } from "@/components/common/toaster";
import { SubmitButton } from "@/components/forms/submit-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  addIntake,
  addOrderLine,
  assignStaff,
  changeOrderStatus,
  confirmQuantities,
  deleteIntake,
  recordProcessingStep,
  removeOrderLine,
  submitQualityCheck,
  updateIntake,
  updateOrderDetails,
} from "@/lib/actions/orders";
import { recordPayment, recordRefund } from "@/lib/actions/payments";
import { formatQuantity } from "@/lib/utils";
import {
  ASSIGNMENT_TASK_LABELS,
  ASSIGNMENT_TASKS,
  COLLECTION_METHOD_LABELS,
  COLLECTION_METHODS,
  NEXT_STATUSES,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  PRICING_UNIT_LABELS,
  PROCESSING_STAGE_LABELS,
  PROCESSING_STAGES,
  RELEASE_METHOD_LABELS,
  RELEASE_METHODS,
  type ActionResult,
  type OrderStatus,
  type PricingUnit,
} from "@/types";

type Action = (
  prev: ActionResult | null,
  formData: FormData,
) => Promise<ActionResult>;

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

const opts = <T extends string>(
  values: readonly T[],
  labels: Record<T, string>,
) => values.map((v) => ({ value: v, label: labels[v] }));

// ---------------------------------------------------------------------------
// Status buttons (the database checks every transition again)
// ---------------------------------------------------------------------------
export function StatusControls({
  orderId,
  status,
  role,
  resumeTo,
}: {
  orderId: string;
  status: OrderStatus;
  role: "staff" | "admin";
  /** For on_hold orders: the stage the order was paused in. */
  resumeTo?: OrderStatus | null;
}) {
  let next = [...NEXT_STATUSES[status]];
  // Ready is only reached through the quality-check checklist.
  if (status === "quality_check")
    next = next.filter((s) => s !== "ready_for_pickup");
  if (status === "on_hold") next = resumeTo ? [resumeTo] : [];
  if (status === "on_hold" && role === "admin") next.push("cancelled");
  if (role === "staff")
    next = next.filter((s) => s !== "cancelled" && s !== "accepted");
  if (next.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {next.map((to) => {
        const isCancel = to === "cancelled";
        const isHold = to === "on_hold";
        const isResume = status === "on_hold" && !isCancel;
        const Icon = isCancel ? Ban : isHold ? PauseCircle : CirclePlay;
        const label = isCancel
          ? status === "submitted"
            ? "Reject"
            : "Cancel order"
          : isHold
            ? "Put on hold"
            : isResume
              ? `Resume (${ORDER_STATUS_LABELS[to]})`
              : status === "submitted"
                ? "Accept order"
                : `Mark ${ORDER_STATUS_LABELS[to]}`;
        return (
          <ConfirmAction
            key={to}
            action={changeOrderStatus}
            hidden={{ orderId, newStatus: to }}
            destructive={isCancel}
            title={`${label}?`}
            description={
              isCancel
                ? "The order will be closed and the customer notified. This cannot be undone."
                : `The status changes from "${ORDER_STATUS_LABELS[status]}" to "${ORDER_STATUS_LABELS[to]}" and the customer is notified.`
            }
            confirmLabel={label}
            reason={
              isCancel || isHold
                ? {
                    label: isCancel
                      ? "Reason (shown to the customer)"
                      : "Why is it on hold?",
                    required: true,
                  }
                : {
                    name: "remarks",
                    label: "Remarks (optional)",
                    required: false,
                  }
            }
            trigger={
              <Button
                variant={
                  isCancel ? "outline" : isHold ? "secondary" : "default"
                }
                className={isCancel ? "text-destructive" : ""}
              >
                <Icon aria-hidden /> {label}
              </Button>
            }
          />
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Intake: one record per bag
// ---------------------------------------------------------------------------
type Intake = {
  id: number | string;
  bag_label: string | null;
  weight_kg: number | null;
  item_count: number | null;
  inspection_notes: string | null;
  damage_notes: string | null;
};

function IntakeFields({
  intake,
  nextLabel,
}: {
  intake?: Intake;
  nextLabel?: string;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Field
        name="bagLabel"
        label="Bag tag"
        defaultValue={intake?.bag_label ?? nextLabel}
        required
        maxLength={40}
      />
      <Field
        name="weightKg"
        label="Weight (kg)"
        type="number"
        step="0.01"
        min="0.01"
        defaultValue={intake?.weight_kg}
        required
      />
      <Field
        name="itemCount"
        label="Pieces"
        type="number"
        min="0"
        step="1"
        defaultValue={intake?.item_count ?? 0}
      />
      <Field
        as="textarea"
        name="inspectionNotes"
        label="Inspection notes"
        className="sm:col-span-3"
        defaultValue={intake?.inspection_notes}
        placeholder="Items found in pockets, colours that may bleed, special fabrics…"
      />
      <Field
        as="textarea"
        name="damageNotes"
        label="Stains or damage found"
        className="sm:col-span-3"
        defaultValue={intake?.damage_notes}
        placeholder="Leave empty if none"
      />
    </div>
  );
}

export function AddIntakeButton({
  orderId,
  nextLabel,
}: {
  orderId: string;
  nextLabel: string;
}) {
  return (
    <FormDialog
      action={addIntake}
      hidden={{ orderId }}
      title="Receive a bag"
      description="Weigh and inspect one bag. Add one record per bag."
      submitLabel="Save bag"
      wide
      trigger={
        <Button size="sm">
          <Plus aria-hidden /> Receive bag
        </Button>
      }
    >
      <IntakeFields nextLabel={nextLabel} />
    </FormDialog>
  );
}

export function EditIntakeButtons({
  orderId,
  intake,
}: {
  orderId: string;
  intake: Intake;
}) {
  return (
    <div className="flex gap-1">
      <FormDialog
        action={updateIntake}
        hidden={{ orderId, intakeId: String(intake.id) }}
        title="Correct bag record"
        description="The previous values are kept in the revision history."
        submitLabel="Save changes"
        wide
        trigger={
          <Button size="sm" variant="ghost">
            <Pencil aria-hidden /> Edit
          </Button>
        }
      >
        <IntakeFields intake={intake} />
      </FormDialog>
      <ConfirmAction
        action={deleteIntake}
        hidden={{ intakeId: String(intake.id) }}
        destructive
        title="Delete this bag record?"
        description="Use this only for a record entered by mistake. A copy is kept in the revision history."
        confirmLabel="Delete record"
        trigger={
          <Button size="sm" variant="ghost" className="text-destructive">
            <Trash2 aria-hidden /> Delete
          </Button>
        }
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Confirm actual quantities (and quoted prices, admin only)
// ---------------------------------------------------------------------------
type Line = {
  id: string;
  pricing_unit: string;
  estimated_quantity: number | null;
  confirmed_quantity: number | null;
  applied_rate: number | null;
  service: { name: string } | null;
};

export function QuantitiesButton({
  orderId,
  lines,
  canPrice,
}: {
  orderId: string;
  lines: Line[];
  canPrice: boolean;
}) {
  const editable = lines.filter((l) => l.pricing_unit !== "flat");
  if (editable.length === 0) return null;
  return (
    <FormDialog
      action={confirmQuantities}
      hidden={{ orderId }}
      title="Confirm quantities"
      description="Enter the actual weight or count measured at the counter. The final charge is recalculated by the database."
      submitLabel="Save quantities"
      wide
      trigger={
        <Button size="sm" variant="outline">
          <Pencil aria-hidden /> Confirm quantities
        </Button>
      }
    >
      <div className="space-y-4">
        {editable.map((l) => {
          const unit = l.pricing_unit as PricingUnit;
          return (
            <div
              key={l.id}
              className="grid gap-3 rounded-xl border p-3 sm:grid-cols-2"
            >
              <p className="text-sm font-medium sm:col-span-2">
                {l.service?.name}{" "}
                <span className="text-muted-foreground font-normal">
                  ({PRICING_UNIT_LABELS[unit]}
                  {l.estimated_quantity != null &&
                    `, customer estimate ${formatQuantity(Number(l.estimated_quantity), unit)}`}
                  )
                </span>
              </p>
              <Field
                name={`qty:${l.id}`}
                label={
                  unit === "per_kg"
                    ? "Actual weight (kg)"
                    : unit === "quotation"
                      ? "Quantity"
                      : "Actual count"
                }
                type="number"
                step={unit === "per_kg" ? "0.01" : "1"}
                min="0"
                defaultValue={l.confirmed_quantity}
              />
              {canPrice && unit === "quotation" && (
                <Field
                  name={`rate:${l.id}`}
                  label="Quoted price per unit (₱)"
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue={l.applied_rate}
                />
              )}
            </div>
          );
        })}
      </div>
    </FormDialog>
  );
}

export function AddLineButton({
  orderId,
  services,
}: {
  orderId: string;
  services: { id: string; name: string }[];
}) {
  return (
    <FormDialog
      action={addOrderLine}
      hidden={{ orderId }}
      title="Add a service"
      description="The current price of the service is copied onto this order."
      submitLabel="Add service"
      trigger={
        <Button size="sm" variant="outline">
          <Plus aria-hidden /> Add service
        </Button>
      }
    >
      <Field
        as="select"
        name="serviceId"
        label="Service"
        placeholder="Choose…"
        options={services.map((s) => ({ value: s.id, label: s.name }))}
        required
      />
      <Field
        name="estimatedQuantity"
        label="Estimated quantity (optional)"
        type="number"
        step="0.01"
        min="0"
      />
    </FormDialog>
  );
}

export function RemoveLineButton({
  lineId,
  name,
}: {
  lineId: string;
  name: string;
}) {
  return (
    <ConfirmAction
      action={removeOrderLine}
      hidden={{ lineId }}
      destructive
      title={`Remove ${name}?`}
      description="Only possible before the laundry is processed."
      confirmLabel="Remove"
      trigger={
        <Button size="sm" variant="ghost" className="text-destructive h-7 px-2">
          <Trash2 aria-hidden /> <span className="sr-only">Remove {name}</span>
        </Button>
      }
    />
  );
}

// ---------------------------------------------------------------------------
// Assignment, processing steps and quality check
// ---------------------------------------------------------------------------
export function AssignForm({
  orderId,
  staff,
}: {
  orderId: string;
  staff: { id: string; full_name: string; active_orders?: number }[];
}) {
  return (
    <ActionForm action={assignStaff} resetOnSuccess className="space-y-3">
      <input type="hidden" name="orderId" value={orderId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          as="select"
          name="staffId"
          label="Staff member"
          placeholder="Choose…"
          required
          options={staff.map((s) => ({
            value: s.id,
            label:
              s.active_orders != null
                ? `${s.full_name} (${s.active_orders} active)`
                : s.full_name,
          }))}
        />
        <Field
          as="select"
          name="task"
          label="Task"
          options={opts(ASSIGNMENT_TASKS, ASSIGNMENT_TASK_LABELS)}
          defaultValue="processing"
        />
      </div>
      <Field
        name="notes"
        label="Note for the staff (optional)"
        maxLength={300}
      />
      <SubmitButton className="h-9 px-4 text-sm">Assign</SubmitButton>
    </ActionForm>
  );
}

export function ProcessingStepForm({
  orderId,
  done,
}: {
  orderId: string;
  done: string[];
}) {
  return (
    <ActionForm
      action={recordProcessingStep}
      resetOnSuccess
      className="space-y-3"
    >
      <input type="hidden" name="orderId" value={orderId} />
      <Field
        as="select"
        name="stage"
        label="Step completed"
        required
        placeholder="Choose…"
        options={PROCESSING_STAGES.map((s) => ({
          value: s,
          label: `${PROCESSING_STAGE_LABELS[s]}${done.includes(s) ? " (recorded)" : ""}`,
        }))}
      />
      <Field
        name="notes"
        label="Notes (optional)"
        maxLength={500}
        placeholder="e.g. Used gentle cycle"
      />
      <SubmitButton className="h-9 px-4 text-sm">Record step</SubmitButton>
    </ActionForm>
  );
}

export function QualityCheckForm({ orderId }: { orderId: string }) {
  return (
    <ActionForm action={submitQualityCheck} className="space-y-3">
      <input type="hidden" name="orderId" value={orderId} />
      <div className="grid gap-2 sm:grid-cols-2">
        <CheckboxField name="isClean" label="Clean, no stains left" />
        <CheckboxField name="isDry" label="Completely dry" />
        <CheckboxField name="isFolded" label="Folded or pressed properly" />
        <CheckboxField name="itemsChecked" label="Item count matches intake" />
        <CheckboxField name="isPackaged" label="Packaged" />
        <CheckboxField name="labelAttached" label="Order label attached" />
      </div>
      <Field
        as="textarea"
        name="issues"
        label="Issues found (required if any box is unchecked)"
        maxLength={1000}
      />
      <Field
        as="select"
        name="outcome"
        label="If there are issues"
        defaultValue="reprocess"
        options={[
          { value: "reprocess", label: "Return the order for reprocessing" },
          {
            value: "hold",
            label: "Keep in quality check (record the issue only)",
          },
        ]}
        hint="When every box is ticked the order is marked ready and the customer is notified."
      />
      <SubmitButton className="h-9 px-4 text-sm">
        Submit quality check
      </SubmitButton>
    </ActionForm>
  );
}

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------
export function PaymentButtons({
  orderId,
  balance,
  canRefund,
}: {
  orderId: string;
  balance: number;
  canRefund: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <FormDialog
        action={recordPayment}
        hidden={{ orderId }}
        title="Record a payment"
        description="Cash is verified immediately. GCash, Maya, bank and card payments need a reference number and can be verified now or later."
        submitLabel="Save payment"
        trigger={
          <Button size="sm">
            <Plus aria-hidden /> Record payment
          </Button>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            name="amount"
            label="Amount (₱)"
            type="number"
            step="0.01"
            min="0.01"
            defaultValue={balance > 0 ? balance.toFixed(2) : ""}
            required
          />
          <Field
            as="select"
            name="method"
            label="Method"
            options={opts(PAYMENT_METHODS, PAYMENT_METHOD_LABELS)}
            defaultValue="cash"
          />
        </div>
        <Field
          name="referenceNo"
          label="Transaction reference (non-cash)"
          maxLength={100}
        />
        <Field name="notes" label="Notes (optional)" maxLength={500} />
        <CheckboxField
          name="verifyNow"
          label="I have checked this transfer in our account"
          hint="Leave unticked to verify later."
        />
      </FormDialog>
      {canRefund && (
        <FormDialog
          action={recordRefund}
          hidden={{ orderId }}
          title="Record a refund"
          description="Refunds are kept as their own records; the original payment is never edited."
          submitLabel="Save refund"
          trigger={
            <Button size="sm" variant="outline">
              Refund
            </Button>
          }
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              name="amount"
              label="Amount (₱)"
              type="number"
              step="0.01"
              min="0.01"
              required
            />
            <Field
              as="select"
              name="method"
              label="Method"
              options={opts(PAYMENT_METHODS, PAYMENT_METHOD_LABELS)}
              defaultValue="cash"
            />
          </div>
          <Field
            as="textarea"
            name="reason"
            label="Reason"
            required
            minLength={3}
            maxLength={500}
          />
        </FormDialog>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Admin: edit order details
// ---------------------------------------------------------------------------
export function OrderDetailsButton({
  order,
}: {
  order: {
    id: string;
    release_method: string;
    collection_method: string;
    delivery_address: string | null;
    discount_amount: number;
    delivery_fee: number;
    estimated_completion: string | null;
    special_instructions: string | null;
    handling_notes: string | null;
  };
}) {
  // datetime-local wants "YYYY-MM-DDTHH:mm" in Philippine time.
  const local = order.estimated_completion
    ? new Date(new Date(order.estimated_completion).getTime() + 8 * 3600 * 1000)
        .toISOString()
        .slice(0, 16)
    : "";
  return (
    <FormDialog
      action={updateOrderDetails}
      hidden={{ orderId: order.id }}
      title="Edit order details"
      submitLabel="Save details"
      wide
      trigger={
        <Button size="sm" variant="outline">
          <Pencil aria-hidden /> Edit details
        </Button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          as="select"
          name="collectionMethod"
          label="Collection"
          options={opts(COLLECTION_METHODS, COLLECTION_METHOD_LABELS)}
          defaultValue={order.collection_method}
        />
        <Field
          as="select"
          name="releaseMethod"
          label="Release"
          options={opts(RELEASE_METHODS, RELEASE_METHOD_LABELS)}
          defaultValue={order.release_method}
        />
        <Field
          name="deliveryAddress"
          label="Address (pickup / delivery)"
          className="sm:col-span-2"
          defaultValue={order.delivery_address}
          maxLength={300}
        />
        <Field
          name="deliveryFee"
          label="Pickup / delivery fee (₱)"
          type="number"
          step="0.01"
          min="0"
          defaultValue={order.delivery_fee}
        />
        <Field
          name="discountAmount"
          label="Discount (₱)"
          type="number"
          step="0.01"
          min="0"
          defaultValue={order.discount_amount}
        />
        <Field
          name="estimatedCompletion"
          label="Estimated completion"
          type="datetime-local"
          defaultValue={local}
          className="sm:col-span-2"
        />
        <Field
          as="textarea"
          name="specialInstructions"
          label="Special instructions"
          className="sm:col-span-2"
          defaultValue={order.special_instructions}
        />
        <Field
          as="textarea"
          name="handlingNotes"
          label="Handling notes"
          className="sm:col-span-2"
          defaultValue={order.handling_notes}
        />
      </div>
    </FormDialog>
  );
}

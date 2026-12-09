import { z } from "zod";
import {
  ASSIGNMENT_TASKS,
  COLLECTION_METHODS,
  FRAGRANCES,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PROCESSING_STAGES,
  RELEASE_METHODS,
} from "@/types";
import { phoneSchema } from "./auth";

/**
 * Server-side validation for every order-related form.
 * The database re-checks the same rules (CHECK constraints and triggers);
 * these schemas exist to give clear messages before anything is sent.
 */

const optionalText = (max: number, message = "Too long.") =>
  z
    .string()
    .trim()
    .max(max, message)
    .optional()
    .transform((v) => (v ? v : undefined));

export const orderItemSchema = z.object({
  serviceId: z.uuid("Choose a service."),
  estimatedQuantity: z.coerce
    .number()
    .positive("Quantity must be greater than zero.")
    .max(500, "That quantity is too large.")
    .optional(),
  notes: optionalText(500),
});

export const placeOrderSchema = z
  .object({
    clientRequestId: z.uuid(), // generated once per form, prevents double submit
    customerId: z.uuid().optional(), // walk-in orders encoded by the shop
    items: z.array(orderItemSchema).min(1, "Select at least one service."),
    collectionMethod: z.enum(COLLECTION_METHODS),
    releaseMethod: z.enum(RELEASE_METHODS),
    deliveryAddress: optionalText(300, "Address is too long."),
    preferredSchedule: z.iso.datetime({ offset: true }).optional(),
    specialInstructions: optionalText(1000),
    fragrancePreference: z.enum(FRAGRANCES).optional(),
    handlingNotes: optionalText(500),
    estimatedBags: z.coerce.number().int().min(1).max(50).optional(),
    recipientName: optionalText(120),
    recipientPhone: phoneSchema.optional(),
  })
  .refine(
    (d) => (d.releaseMethod !== "delivery" && d.collectionMethod !== "pickup") || Boolean(d.deliveryAddress),
    { message: "Enter the address for pickup or delivery.", path: ["deliveryAddress"] },
  );

export type PlaceOrderInput = z.infer<typeof placeOrderSchema>;

export const updateStatusSchema = z
  .object({
    orderId: z.uuid(),
    newStatus: z.enum(ORDER_STATUSES),
    remarks: optionalText(500),
    reason: optionalText(500),
  })
  .refine((d) => !["cancelled", "on_hold"].includes(d.newStatus) || Boolean(d.reason), {
    message: "Please give a reason.",
    path: ["reason"],
  });

export const intakeSchema = z.object({
  orderId: z.uuid(),
  bagLabel: z.string().trim().min(1, "Enter the bag tag.").max(40, "Bag tag is too long."),
  weightKg: z.coerce.number().positive("Weight must be greater than zero.").max(500, "Weight is too large."),
  itemCount: z.coerce.number().int("Use a whole number.").min(0, "Cannot be negative."),
  inspectionNotes: optionalText(1000),
  damageNotes: optionalText(1000),
});

export const processingStepSchema = z.object({
  orderId: z.uuid(),
  stage: z.enum(PROCESSING_STAGES),
  notes: optionalText(500),
});

export const qualityCheckSchema = z.object({
  orderId: z.uuid(),
  isClean: z.boolean(),
  isDry: z.boolean(),
  isFolded: z.boolean(),
  itemsChecked: z.boolean(),
  isPackaged: z.boolean(),
  labelAttached: z.boolean(),
  issues: optionalText(1000),
  reprocess: z.boolean(),
});

export const assignmentSchema = z.object({
  orderId: z.uuid(),
  staffId: z.uuid("Choose a staff member."),
  task: z.enum(ASSIGNMENT_TASKS),
  notes: optionalText(300),
});

export const orderDetailsSchema = z
  .object({
    orderId: z.uuid(),
    releaseMethod: z.enum(RELEASE_METHODS),
    collectionMethod: z.enum(COLLECTION_METHODS),
    deliveryAddress: optionalText(300),
    discountAmount: z.coerce.number().min(0, "Cannot be negative.").max(100_000),
    deliveryFee: z.coerce.number().min(0, "Cannot be negative.").max(100_000),
    estimatedCompletion: z.string().optional(),
    specialInstructions: optionalText(1000),
    handlingNotes: optionalText(500),
  })
  .refine(
    (d) => (d.releaseMethod !== "delivery" && d.collectionMethod !== "pickup") || Boolean(d.deliveryAddress),
    { message: "An address is needed for pickup or delivery.", path: ["deliveryAddress"] },
  );

export const paymentSchema = z
  .object({
    orderId: z.uuid(),
    amount: z.coerce.number().positive("Amount must be greater than zero.").max(1_000_000),
    method: z.enum(PAYMENT_METHODS),
    referenceNo: optionalText(100),
    notes: optionalText(500),
    verifyNow: z.boolean(),
  })
  .refine((d) => d.method === "cash" || Boolean(d.referenceNo), {
    message: "Enter the transaction reference number.",
    path: ["referenceNo"],
  });

export const refundSchema = z.object({
  orderId: z.uuid(),
  amount: z.coerce.number().positive("Amount must be greater than zero.").max(1_000_000),
  method: z.enum(PAYMENT_METHODS),
  reason: z.string().trim().min(3, "Explain why the refund is given.").max(500),
});

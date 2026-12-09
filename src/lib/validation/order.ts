import { z } from "zod";
import { ORDER_STATUSES, PAYMENT_METHODS, RELEASE_METHODS } from "@/types";

/**
 * Schemas for order-related forms. Part 2 builds the screens; the schemas are
 * defined now so the rules match the database from the start.
 */

export const orderItemSchema = z.object({
  serviceId: z.string().uuid("Choose a service."),
  estimatedQuantity: z.coerce
    .number()
    .positive("Quantity must be greater than zero.")
    .max(500, "That quantity is too large.")
    .optional(),
  notes: z.string().trim().max(500).optional(),
});

export const placeOrderSchema = z
  .object({
    clientRequestId: z.string().uuid(), // generated once per form, prevents double submit
    items: z.array(orderItemSchema).min(1, "Select at least one service."),
    releaseMethod: z.enum(RELEASE_METHODS),
    deliveryAddress: z.string().trim().max(300).optional(),
    preferredSchedule: z.string().datetime({ offset: true }).optional(),
    specialInstructions: z.string().trim().max(1000).optional(),
  })
  .refine((d) => d.releaseMethod !== "delivery" || (d.deliveryAddress?.length ?? 0) > 0, {
    message: "A delivery address is required for delivery orders.",
    path: ["deliveryAddress"],
  });

export const updateStatusSchema = z
  .object({
    orderId: z.string().uuid(),
    newStatus: z.enum(ORDER_STATUSES),
    remarks: z.string().trim().max(500).optional(),
    reason: z.string().trim().max(500).optional(),
  })
  .refine(
    (d) => !["cancelled", "on_hold"].includes(d.newStatus) || (d.reason?.length ?? 0) > 0,
    { message: "Please give a reason.", path: ["reason"] },
  );

export const intakeSchema = z.object({
  orderId: z.string().uuid(),
  bagLabel: z.string().trim().min(1, "Enter the bag tag.").max(40),
  weightKg: z.coerce.number().positive("Weight must be greater than zero.").max(500),
  itemCount: z.coerce.number().int().min(0),
  inspectionNotes: z.string().trim().max(1000).optional(),
});

export const paymentSchema = z
  .object({
    orderId: z.string().uuid(),
    amount: z.coerce.number().positive("Amount must be greater than zero.").max(1_000_000),
    method: z.enum(PAYMENT_METHODS),
    referenceNo: z.string().trim().max(100).optional(),
  })
  .refine((d) => d.method === "cash" || (d.referenceNo?.length ?? 0) > 0, {
    message: "Enter the transaction reference number.",
    path: ["referenceNo"],
  });

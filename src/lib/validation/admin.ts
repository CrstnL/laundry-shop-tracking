import { z } from "zod";
import { PRICING_UNITS, SERVICE_ICONS, USER_ROLES } from "@/types";
import { emailSchema, passwordSchema, phoneSchema } from "./auth";

export const serviceSchema = z
  .object({
    name: z.string().trim().min(2, "Enter a service name.").max(80, "Name is too long."),
    description: z.string().trim().max(500, "Description is too long.").optional(),
    category: z.enum(["main", "add_on"]),
    pricingUnit: z.enum(PRICING_UNITS),
    rate: z.coerce.number().min(0, "Rate cannot be negative.").max(100_000).optional(),
    minimumCharge: z.coerce.number().min(0, "Cannot be negative.").max(100_000),
    turnaroundHours: z.coerce.number().int("Use whole hours.").min(1, "At least 1 hour.").max(720, "At most 30 days."),
    icon: z.enum(SERVICE_ICONS),
    isActive: z.boolean(),
  })
  .refine((d) => d.pricingUnit === "quotation" || d.rate !== undefined, {
    message: "Enter the rate (only quotation services may leave it empty).",
    path: ["rate"],
  });

export const adminProfileSchema = z.object({
  userId: z.uuid(),
  fullName: z.string().trim().min(2, "Enter the full name.").max(120),
  phone: phoneSchema.or(z.literal("")).transform((v) => (v === "" ? null : v)),
  address: z
    .string()
    .trim()
    .max(300)
    .transform((v) => (v === "" ? null : v)),
});

export const createAccountSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the full name.").max(120),
  email: emailSchema,
  phone: phoneSchema.or(z.literal("")).transform((v) => (v === "" ? null : v)),
  role: z.enum(USER_ROLES),
  password: passwordSchema,
});

const time = z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM.");

export const settingsSchema = z.object({
  shopName: z.string().trim().min(2, "Enter the shop name.").max(80),
  tagline: z.string().trim().max(160).optional(),
  aboutText: z.string().trim().max(1500).optional(),
  contactPhone: phoneSchema.optional(),
  contactEmail: emailSchema.optional(),
  address: z.string().trim().max(300).optional(),
  facebookUrl: z.url({ protocol: /^https$/, message: "Use a full https:// link." }).optional(),
  instagramUrl: z.url({ protocol: /^https$/, message: "Use a full https:// link." }).optional(),
  logoUrl: z.url({ protocol: /^https$/, message: "Use a full https:// link to an image." }).optional(),
  contactIsSample: z.boolean(),
  pickupEnabled: z.boolean(),
  deliveryEnabled: z.boolean(),
  deliveryFee: z.coerce.number().min(0).max(100_000),
  minLeadHours: z.coerce.number().int().min(0).max(168),
  bookingDaysAhead: z.coerce.number().int().min(1).max(60),
  slotMinutes: z.coerce.number().refine((v) => [30, 60, 90, 120].includes(v), "Choose 30, 60, 90 or 120."),
  maxOrdersPerSlot: z.coerce.number().int().min(1).max(100),
  notifyProcessingUpdates: z.boolean(),
  notifyPaymentUpdates: z.boolean(),
});

export const hoursRowSchema = z
  .object({
    day: z.number().int().min(0).max(6),
    isClosed: z.boolean(),
    opensAt: time.optional(),
    closesAt: time.optional(),
  })
  .refine((d) => d.isClosed || (d.opensAt && d.closesAt && d.closesAt > d.opensAt), {
    message: "Closing time must be after opening time.",
    path: ["closesAt"],
  });

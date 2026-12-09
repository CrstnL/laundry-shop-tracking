import { z } from "zod";
import { phoneSchema } from "./auth";

/** Fields a user may edit on their own profile. Role/email are NOT here on purpose. */
export const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name.").max(120, "Name is too long."),
  phone: phoneSchema.or(z.literal("")).transform((v) => (v === "" ? null : v)),
  address: z
    .string()
    .trim()
    .max(300, "Address is too long.")
    .transform((v) => (v === "" ? null : v)),
});

export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;

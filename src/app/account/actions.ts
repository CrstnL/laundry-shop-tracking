"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fieldErrorsFrom, profileUpdateSchema } from "@/lib/validation";
import type { ActionResult } from "@/types";

/**
 * Update the logged-in user's own profile.
 * Only full_name, phone and address are sent. Even if someone crafted a request
 * that included "role", the profiles_before_update trigger would reject it.
 */
export async function updateProfile(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false, message: "Your session has expired. Please sign in again." };

  const parsed = profileUpdateSchema.safeParse({
    fullName: formData.get("fullName"),
    phone: formData.get("phone") ?? "",
    address: formData.get("address") ?? "",
  });
  if (!parsed.success) {
    return { ok: false, message: "Please fix the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.fullName,
      phone: parsed.data.phone,
      address: parsed.data.address,
    })
    .eq("id", profile.id);

  if (error) return { ok: false, message: "We could not save your profile. Please try again." };

  revalidatePath("/", "layout");
  return { ok: true, message: "Profile saved." };
}

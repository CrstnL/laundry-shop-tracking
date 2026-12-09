"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { done, fail, friendlyDbError } from "@/lib/actions/helpers";
import type { ActionResult } from "@/types";

// RLS limits every statement below to the signed-in user's own notifications.

export async function markNotificationRead(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireRole(["customer", "staff", "admin"]);
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("id", String(formData.get("notificationId") ?? ""));
  if (error) return fail(friendlyDbError(error));
  revalidatePath("/", "layout");
  return done("Marked as read.");
}

export async function markAllNotificationsRead(): Promise<void> {
  await requireRole(["customer", "staff", "admin"]);
  const supabase = await createClient();
  await supabase.from("notifications").update({ is_read: true }).eq("is_read", false);
  revalidatePath("/", "layout");
}

export async function deleteNotification(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireRole(["customer", "staff", "admin"]);
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .delete()
    .eq("id", String(formData.get("notificationId") ?? ""));
  if (error) return fail(friendlyDbError(error));
  revalidatePath("/", "layout");
  return done("Notification deleted.");
}

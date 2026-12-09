import "server-only";

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { OperatingHours, ShopSettings } from "@/types";

/** The single shop_settings row (readable by everyone, editable by admins). */
export const getShopSettings = cache(async (): Promise<ShopSettings> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("shop_settings").select("*").single();
  if (error || !data) throw new Error("Shop settings are missing. Run supabase/schema_part2.sql.");
  return data;
});

/** Opening hours ordered Sunday → Saturday. */
export const getOperatingHours = cache(async (): Promise<OperatingHours[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("operating_hours").select("*").order("day_of_week");
  return data ?? [];
});

export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "07:00:00" → "7:00 AM" */
export function formatClock(value: string | null) {
  if (!value) return "";
  const [h, m] = value.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${suffix}`;
}

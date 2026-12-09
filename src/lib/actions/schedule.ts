"use server";

import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type Slot = { start: string; booked: number; capacity: number; available: boolean };

/** Time slots for one day, computed by public.get_schedule_slots() from opening hours and bookings. */
export async function getScheduleSlots(day: string): Promise<{ slots: Slot[]; error?: string }> {
  await requireRole(["customer", "admin"]);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { slots: [], error: "Choose a valid date." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_schedule_slots", { p_date: day });
  if (error) return { slots: [], error: "Could not load time slots. Please try again." };
  return {
    slots: (data ?? []).map((s) => ({
      start: s.slot_start,
      booked: s.booked,
      capacity: s.capacity,
      available: s.is_available,
    })),
  };
}

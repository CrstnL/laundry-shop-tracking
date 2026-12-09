import { createClient } from "@/lib/supabase/server";
import { manilaToday } from "@/lib/utils";
import type { AdminReport } from "@/types";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Reads ?from=&to= (Philippine dates). Defaults to the current month. */
export function readRange(sp: Record<string, string | string[] | undefined>) {
  const one = (k: string) => {
    const v = sp[k];
    return typeof v === "string" && DATE.test(v) ? v : undefined;
  };
  const today = manilaToday();
  let from = one("from") ?? `${today.slice(0, 8)}01`;
  let to = one("to") ?? today;
  if (from > to) [from, to] = [to, from];
  return { from, to };
}

/** public.get_admin_report() aggregates everything in SQL and refuses non-admins. */
export async function getReport(from: string, to: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_admin_report", { p_from: from, p_to: to });
  return { report: data as unknown as AdminReport | null, error };
}

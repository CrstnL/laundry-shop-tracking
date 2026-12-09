import type { Metadata } from "next";
import { CircleCheck, ClipboardList, PauseCircle, Scale, ShieldCheck, Shirt, Timer } from "lucide-react";
import { FormMessage } from "@/components/forms/form-message";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { StaffDashboardSummary } from "@/types";

export const metadata: Metadata = { title: "Staff dashboard" };

const EMPTY: StaffDashboardSummary = {
  assigned_active: 0, to_receive: 0, processing: 0, quality_check: 0, ready: 0, on_hold: 0, completed_today: 0,
};

export default async function StaffDashboard({
  searchParams,
}: {
  searchParams: Promise<{ message?: string }>;
}) {
  const profile = (await getCurrentProfile())!;
  const supabase = await createClient();
  const { message } = await searchParams;

  // SQL function public.get_staff_dashboard_summary(): counts ONLY orders assigned to this staff member.
  const { data, error } = await supabase.rpc("get_staff_dashboard_summary");
  const s = (data as unknown as StaffDashboardSummary | null) ?? EMPTY;

  return (
    <>
      {message === "password-updated" && (
        <div className="mb-4">
          <FormMessage ok message="Your password was updated." />
        </div>
      )}
      <PageHeader
        title={`Good day, ${profile.full_name.split(" ")[0]}`}
        description="Your assigned laundry work at a glance."
      />
      {error && <FormMessage message="Could not load your summary. Please refresh." />}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Active assigned orders" value={s.assigned_active} icon={ClipboardList} />
        <StatCard label="To receive / weigh" value={s.to_receive} icon={Scale} />
        <StatCard label="Processing" value={s.processing} icon={Shirt} />
        <StatCard label="Quality check" value={s.quality_check} icon={ShieldCheck} />
        <StatCard label="Ready for release" value={s.ready} icon={CircleCheck} />
        <StatCard label="On hold" value={s.on_hold} icon={PauseCircle} />
        <StatCard label="Completed today" value={s.completed_today} icon={Timer} />
      </div>
    </>
  );
}

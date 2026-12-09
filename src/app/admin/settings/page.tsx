import type { Metadata } from "next";
import { HoursForm, ShopSettingsForm } from "@/components/admin/settings-forms";
import { PageHeader } from "@/components/layout/page-header";
import { getOperatingHours, getShopSettings } from "@/lib/data/settings";

export const metadata: Metadata = { title: "Settings" };

export default async function AdminSettingsPage() {
  const [settings, hours] = await Promise.all([getShopSettings(), getOperatingHours()]);
  return (
    <>
      <PageHeader title="Settings" description="Shop details, booking rules, pickup and delivery, notifications and opening hours." />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ShopSettingsForm s={settings} />
        <div>
          <HoursForm hours={hours} />
        </div>
      </div>
    </>
  );
}

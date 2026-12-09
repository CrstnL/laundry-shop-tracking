import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { getCurrentProfile } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/roles";
import { formatDateTime } from "@/lib/utils";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "My profile" };

export default async function AccountPage() {
  const profile = (await getCurrentProfile())!;

  return (
    <>
      <PageHeader title="My profile" description="Update your contact details." />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card className="rounded-2xl border-0 shadow-sm">
          <CardHeader>
            <CardTitle>Contact details</CardTitle>
          </CardHeader>
          <CardContent>
            <ProfileForm profile={profile} />
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-0 shadow-sm">
          <CardHeader>
            <CardTitle>Account</CardTitle>
            <CardDescription>Only an administrator can change your role.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p>
              <span className="text-muted-foreground">Email:</span> {profile.email}
            </p>
            <p>
              <span className="text-muted-foreground">Role:</span>{" "}
              <Badge variant="secondary">{ROLE_LABELS[profile.role]}</Badge>
            </p>
            <p>
              <span className="text-muted-foreground">Member since:</span> {formatDateTime(profile.created_at)}
            </p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

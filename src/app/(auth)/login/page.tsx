import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormMessage } from "@/components/forms/form-message";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

const NOTICES: Record<string, { ok: boolean; text: string }> = {
  "logged-out": { ok: true, text: "You have been signed out." },
  "link-expired": { ok: false, text: "That link is invalid or has expired. Please try again." },
  inactive: { ok: false, text: "This account is deactivated. Please contact the shop." },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; message?: string; error?: string }>;
}) {
  const { next, message, error } = await searchParams;
  const notice = NOTICES[error ?? message ?? ""];

  return (
    <Card className="mx-auto w-full max-w-md rounded-3xl border-0 shadow-xl shadow-brand-sky/10">
      <CardHeader>
        <CardTitle className="text-2xl">Welcome back</CardTitle>
        <CardDescription>Sign in to track your laundry or manage the shop.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {notice && <FormMessage ok={notice.ok} message={notice.text} />}
        <LoginForm next={next} />
        <p className="text-center text-sm text-muted-foreground">
          New customer?{" "}
          <Link href="/register" className="font-semibold text-brand-blue hover:underline">
            Create an account
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

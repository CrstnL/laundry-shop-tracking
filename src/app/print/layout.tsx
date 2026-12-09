import { requireRole } from "@/lib/auth";

/** Plain white layout for printing. Any signed-in role; RLS decides which orders load. */
export default async function PrintLayout({ children }: { children: React.ReactNode }) {
  await requireRole(["customer", "staff", "admin"]);
  return <div className="mx-auto max-w-3xl bg-white p-6 text-black print:max-w-none print:p-0">{children}</div>;
}

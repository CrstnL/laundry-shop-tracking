import { requireRole } from "@/lib/auth";
import { getReport, readRange } from "@/lib/data/reports";
import { ORDER_STATUS_LABELS, type OrderStatus } from "@/types";

/** CSV export of the report for the chosen dates (opens in Excel / Google Sheets). Admin only. */
export async function GET(request: Request) {
  await requireRole(["admin"]);
  const sp = Object.fromEntries(new URL(request.url).searchParams);
  const { from, to } = readRange(sp);
  const { report, error } = await getReport(from, to);
  if (error || !report) return new Response("Could not build the report.", { status: 500 });

  const cell = (v: unknown) => {
    const s = String(v ?? "");
    // Quote every cell and neutralise spreadsheet formulas.
    return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  };
  const rows: unknown[][] = [];
  const add = (...r: unknown[]) => rows.push(r);

  add(`Laundry report ${from} to ${to}`);
  add();
  add("Summary");
  add("Orders", report.totals.orders);
  add("Completed", report.totals.completed);
  add("Cancelled", report.totals.cancelled);
  add("Collected (verified)", report.totals.collected);
  add("Refunded", report.totals.refunded);
  add("Outstanding (all open orders)", report.totals.outstanding);
  add();
  add("Daily", "Orders", "Completed", "Cancelled", "Revenue");
  report.daily.forEach((d) => add(d.day, d.orders, d.completed, d.cancelled, d.revenue));
  add();
  add("Status", "Orders");
  Object.entries(report.status_distribution).forEach(([s, n]) => add(ORDER_STATUS_LABELS[s as OrderStatus] ?? s, n));
  add();
  add("Service", "Orders", "Quantity", "Sales");
  report.services.forEach((s) => add(s.name, s.order_count, s.quantity, s.sales));
  add();
  add("Staff", "Active orders", "Processing steps", "Quality checks", "Bags received", "Orders completed");
  report.staff.forEach((s) => add(s.full_name, s.active_orders, s.processing_steps, s.quality_checks, s.bags_received, s.orders_completed));
  add();
  add("Cancelled order", "Customer", "Reason", "Created");
  report.cancelled.forEach((c) => add(c.reference_no, c.customer, c.reason, c.created_at));
  add();
  add("Outstanding order", "Customer", "Status", "Total", "Balance");
  report.outstanding.forEach((o) => add(o.reference_no, o.customer, ORDER_STATUS_LABELS[o.status], o.total_due, o.balance));

  const csv = "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="laundry-report-${from}-to-${to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

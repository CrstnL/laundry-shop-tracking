import type { UserRole } from "@/types";

/**
 * Role & permission helpers for the USER INTERFACE.
 *
 * These only decide what to show (menus, buttons, redirects). They are NOT the
 * security boundary: every permission below is enforced again by Row Level
 * Security policies and triggers in supabase/schema.sql.
 */

/** Where each role lands after logging in. */
export const DASHBOARD_PATH: Record<UserRole, string> = {
  customer: "/customer",
  staff: "/staff",
  admin: "/admin",
};

export const ROLE_LABELS: Record<UserRole, string> = {
  customer: "Customer",
  staff: "Laundry Staff",
  admin: "Administrator",
};

export function isUserRole(value: unknown): value is UserRole {
  return value === "customer" || value === "staff" || value === "admin";
}

export function dashboardPathFor(role: UserRole | null | undefined) {
  return role ? DASHBOARD_PATH[role] : "/login";
}

/** Actions the UI may offer per role (mirrors the RLS policy table in docs/ARCHITECTURE.md). */
export const PERMISSIONS = {
  placeOrder: ["customer", "staff", "admin"],
  cancelOwnSubmittedOrder: ["customer"],
  acceptOrCancelOrders: ["admin"],
  updateAssignedOrderStatus: ["staff", "admin"],
  recordIntake: ["staff", "admin"],
  confirmQuantity: ["staff", "admin"],
  submitPaymentReference: ["customer"],
  recordAndVerifyPayments: ["admin"],
  manageServicesAndPrices: ["admin"],
  manageUsersAndRoles: ["admin"],
  assignStaff: ["admin"],
  viewRevenue: ["admin"],
} as const satisfies Record<string, readonly UserRole[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: UserRole | null | undefined, permission: Permission) {
  return role ? (PERMISSIONS[permission] as readonly UserRole[]).includes(role) : false;
}

/**
 * Only allow redirects to paths inside this site (prevents "open redirect"
 * attacks such as /login?next=https://evil.example).
 */
export function safeNextPath(next: string | null | undefined) {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  return next;
}

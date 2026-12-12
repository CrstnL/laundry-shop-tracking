-- =============================================================================
-- Laundry Shop Order and Tracking System — Part 3: two roles only
-- Run AFTER schema.sql and schema_part2.sql (and before seed.sql on a new
-- project). Safe to run more than once.
--
-- The shop now has exactly two kinds of users:
--   * customer — places and tracks their own orders
--   * admin    — runs the shop: intake, processing, quality check, payments,
--                release, services, customers, reports and settings
--
-- What this script does:
--   1. Ends every open staff assignment (the history rows are kept).
--   2. Turns any existing staff account into a DEACTIVATED customer account,
--      so nobody keeps staff access and past records stay linked.
--   3. Replaces the role CHECK constraint so only 'customer' and 'admin' can
--      ever be stored again.
--
-- Staff-only helpers from Part 1/2 (private.is_staff, the order_assignments
-- table and its policies, get_staff_dashboard_summary) are left in place:
-- with no staff role they can never match anyone, and order_assignments
-- rejects new rows because its trigger only accepts active staff accounts.
-- Admins already had every permission staff had, so no policy changes are
-- needed for the admin to do the processing work.
-- =============================================================================

begin;

-- 1. Close open assignments (must run while the staff accounts still exist,
--    because the assignment trigger checks the assignee on every update).
update public.order_assignments
   set is_active = false
 where is_active;

-- 2. Retire staff accounts. Running in the SQL Editor counts as the trusted
--    backend, so the profile trigger allows the role/status change.
update public.profiles
   set role = 'customer',
       is_active = false
 where role = 'staff';

-- 3. Only two roles from now on.
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in ('customer', 'admin'));

comment on column public.profiles.role is
  'customer (default for public sign-up) | admin. Only an admin can change it.';

commit;

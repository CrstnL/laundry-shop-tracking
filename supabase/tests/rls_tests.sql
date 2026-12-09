-- =============================================================================
--  Automated security (RLS) and business-rule tests — 126 checks
-- =============================================================================
--  HOW TO RUN
--    Supabase: paste the whole file into SQL Editor and click Run.
--    psql:     psql "$DATABASE_URL" -1 -f supabase/tests/rls_tests.sql
--
--  NOTHING IS SAVED. The script finishes by deliberately raising an error
--  that contains the test report. An error makes PostgreSQL roll back the
--  whole script, so the test users, orders and payments disappear.
--  So the "ERROR: TEST REPORT ..." you see at the end IS the result:
--    "passed=126 failed=0" means every check passed.
--
--  HOW IT WORKS
--    tests.login(user_id) imitates a logged-in website user: it switches to the
--    "authenticated" database role and sets request.jwt.claims exactly like
--    Supabase does for real API requests, so RLS applies for real.
--    "reset role" switches back to the database owner for setup steps.
-- =============================================================================

create schema tests;
create table tests.results (
  id      serial primary key,
  label   text not null,
  passed  boolean not null,
  detail  text
);
grant usage on schema tests to authenticated, anon;
grant all on tests.results to authenticated, anon;
grant usage on sequence tests.results_id_seq to authenticated, anon;

-- Pretend to be a website user.
create function tests.login(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
                     json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create function tests.login_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end $$;

create function tests.logout() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
end $$;

-- Record a boolean check.
create function tests.check(p_label text, p_ok boolean, p_detail text default null) returns void
language plpgsql as $$
begin
  insert into tests.results (label, passed, detail) values (p_label, coalesce(p_ok, false), p_detail);
end $$;

-- The statement MUST fail (permission denied, RLS violation or business-rule error).
create function tests.expect_error(p_label text, p_sql text) returns void
language plpgsql as $$
begin
  execute p_sql;
  insert into tests.results (label, passed, detail) values (p_label, false, 'expected an error but statement succeeded');
exception when others then
  insert into tests.results (label, passed, detail) values (p_label, true, sqlerrm);
end $$;

-- The statement MUST succeed.
create function tests.expect_ok(p_label text, p_sql text) returns void
language plpgsql as $$
begin
  execute p_sql;
  insert into tests.results (label, passed, detail) values (p_label, true, null);
exception when others then
  insert into tests.results (label, passed, detail) values (p_label, false, sqlerrm);
end $$;

-- How many rows did a statement touch? (RLS-blocked UPDATE/DELETE silently touch 0.)
create function tests.row_count(p_sql text) returns integer
language plpgsql as $$
declare n integer;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end $$;

grant execute on all functions in schema tests to authenticated, anon;

-- -----------------------------------------------------------------------------
-- Setup (as database owner): five test accounts created through auth.users,
-- exactly like a real sign-up, so the profile trigger runs.
-- -----------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'test.admin@example.com',  '{"full_name":"Test Admin"}'),
  ('00000000-0000-0000-0000-0000000000b1', 'test.staff1@example.com', '{"full_name":"Test Staff One"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'test.staff2@example.com', '{"full_name":"Test Staff Two"}'),
  ('00000000-0000-0000-0000-0000000000c1', 'test.cust1@example.com',  '{"full_name":"Test Customer One","phone":"09171234567"}'),
  -- Malicious sign-up that tries to become admin through metadata:
  ('00000000-0000-0000-0000-0000000000c2', 'test.cust2@example.com',  '{"full_name":"Sneaky Customer","role":"admin"}');

select tests.check('T01 sign-up trigger creates a profile for every new user',
  (select count(*) from public.profiles where email like 'test.%@example.com') = 5);
select tests.check('T02 role metadata is ignored: sneaky sign-up is still a customer',
  (select role from public.profiles where id = '00000000-0000-0000-0000-0000000000c2') = 'customer');

-- Authorized role assignment (done by the owner in the SQL Editor).
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set role = 'staff' where id in ('00000000-0000-0000-0000-0000000000b1',
                                                       '00000000-0000-0000-0000-0000000000b2');

-- Test services (prices used in later checks).
insert into public.services (id, name, category, pricing_unit, rate, minimum_charge, turnaround_hours) values
  ('00000000-0000-0000-0000-00000000005a', 'TEST Wash Dry Fold', 'main',   'per_kg',  35.00, 150.00, 24),
  ('00000000-0000-0000-0000-00000000005b', 'TEST Stain Treatment', 'add_on', 'flat', 50.00,   0.00, 24),
  ('00000000-0000-0000-0000-00000000005c', 'TEST Inactive Service', 'main', 'per_kg', 99.00,   0.00, 24);
update public.services set is_active = false where id = '00000000-0000-0000-0000-00000000005c';

-- -----------------------------------------------------------------------------
-- Anonymous visitor
-- -----------------------------------------------------------------------------
select tests.login_anon();
select tests.check('T03 anon sees active services only',
  (select count(*) from public.services where name like 'TEST %') = 2);
select tests.expect_error('T04 anon cannot read orders', 'select count(*) from public.orders');
select tests.expect_error('T05 anon cannot read profiles', 'select count(*) from public.profiles');
reset role;

-- -----------------------------------------------------------------------------
-- Customer 1: profile rules
-- -----------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-0000000000c1');
select tests.check('T06 customer sees only their own profile',
  (select count(*) from public.profiles) = 1);
select tests.expect_error('T07 customer cannot promote themselves to admin',
  $$update public.profiles set role = 'admin' where id = auth.uid()$$);
select tests.expect_error('T08 customer cannot change their own email in profiles',
  $$update public.profiles set email = 'x@example.com' where id = auth.uid()$$);
select tests.expect_ok('T09 customer can update their own name and phone',
  $$update public.profiles set full_name = 'Customer One Updated', phone = '09181234567' where id = auth.uid()$$);
select tests.check('T10 customer cannot update another profile (0 rows touched)',
  tests.row_count($$update public.profiles set full_name = 'Hacked' where id = '00000000-0000-0000-0000-0000000000c2'$$) = 0);
select tests.expect_error('T11 customer cannot insert a profile directly',
  $$insert into public.profiles (id, full_name, email) values (gen_random_uuid(), 'Fake', 'fake@example.com')$$);
select tests.expect_error('T12 customer cannot create a service',
  $$insert into public.services (name, pricing_unit, rate) values ('Free laundry', 'per_kg', 0)$$);

-- -----------------------------------------------------------------------------
-- Customer 1 places an order
-- -----------------------------------------------------------------------------
select tests.expect_error('T13 order with only an add-on is rejected',
  $$select public.place_order('11111111-1111-1111-1111-111111111110',
     '[{"service_id":"00000000-0000-0000-0000-00000000005b"}]')$$);
select tests.expect_error('T14 inactive service cannot be ordered',
  $$select public.place_order('11111111-1111-1111-1111-111111111112',
     '[{"service_id":"00000000-0000-0000-0000-00000000005c","estimated_quantity":3}]')$$);

select set_config('test.order1', (public.place_order(
  '11111111-1111-1111-1111-111111111111',
  '[{"service_id":"00000000-0000-0000-0000-00000000005a","estimated_quantity":5},
    {"service_id":"00000000-0000-0000-0000-00000000005b"}]'::jsonb,
  'pickup', null, (((now() at time zone 'Asia/Manila')::date + 1) + time '10:00') at time zone 'Asia/Manila', 'Please use mild detergent')).id::text, true);

select tests.check('T15 order created with status submitted and LND reference',
  (select status = 'submitted' and reference_no ~ '^LND-[0-9]{6}-[0-9]{5}$'
   from public.orders where id = current_setting('test.order1')::uuid));
select tests.check('T16 same request id twice returns the SAME order (no duplicate)',
  (public.place_order('11111111-1111-1111-1111-111111111111',
     '[{"service_id":"00000000-0000-0000-0000-00000000005a","estimated_quantity":5}]')).id
  = current_setting('test.order1')::uuid
  and (select count(*) from public.orders) = 1);
select tests.check('T17 price snapshot copied from services (rate 35.00)',
  (select applied_rate from public.order_services
   where order_id = current_setting('test.order1')::uuid
     and service_id = '00000000-0000-0000-0000-00000000005a') = 35.00);
select tests.check('T18 estimate total = max(5 kg × 35, 150) + 50 = 225.00',
  (select total_due from public.order_financials where order_id = current_setting('test.order1')::uuid) = 225.00);
select tests.check('T19 new order is unpaid',
  (select payment_status from public.order_financials where order_id = current_setting('test.order1')::uuid) = 'unpaid');
select tests.check('T20 status history has the "submitted" entry',
  (select count(*) from public.order_status_logs
   where order_id = current_setting('test.order1')::uuid and to_status = 'submitted') = 1);
select tests.expect_error('T21 customer cannot give themselves a discount',
  format($$update public.orders set discount_amount = 100 where id = %L$$, current_setting('test.order1')));
select tests.expect_error('T22 customer cannot jump the workflow (submitted → processing)',
  format($$select public.update_order_status(%L, 'processing')$$, current_setting('test.order1')));
select tests.expect_error('T23 customer cannot change the applied rate',
  format($$update public.order_services set applied_rate = 1 where order_id = %L$$, current_setting('test.order1')));
select tests.expect_error('T24 customer cannot write the status history directly',
  format($$insert into public.order_status_logs (order_id, to_status) values (%L, 'released')$$, current_setting('test.order1')));
select tests.expect_error('T25 customer cannot record a verified/cash payment',
  format($$insert into public.payments (order_id, amount, method, status) values (%L, 225, 'cash', 'verified')$$, current_setting('test.order1')));
select tests.expect_error('T26 customer cannot write line_total (generated column)',
  format($$update public.order_services set line_total = 1 where order_id = %L$$, current_setting('test.order1')));
reset role;

-- -----------------------------------------------------------------------------
-- Customer 2 must not see or touch Customer 1's data
-- -----------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-0000000000c2');
select tests.check('T27 other customer sees 0 orders of customer 1',
  (select count(*) from public.orders) = 0);
select tests.check('T28 other customer sees 0 order lines / logs / payments of customer 1',
  (select count(*) from public.order_services) + (select count(*) from public.order_status_logs)
  + (select count(*) from public.payments) = 0);
select tests.expect_error('T29 other customer cannot cancel customer 1''s order',
  format($$select public.update_order_status(%L, 'cancelled', null, 'not mine')$$, current_setting('test.order1')));
select tests.expect_error('T30 customer cannot place an order for someone else',
  $$select public.place_order(gen_random_uuid(),
     '[{"service_id":"00000000-0000-0000-0000-00000000005a","estimated_quantity":2}]',
     'pickup', null, null, null, '00000000-0000-0000-0000-0000000000c1')$$);
select tests.expect_error('T31 customer cannot call the admin dashboard function',
  $$select public.get_admin_dashboard_summary()$$);
reset role;

-- -----------------------------------------------------------------------------
-- Admin changes price; old order keeps its price
-- -----------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-0000000000a1');
select tests.expect_ok('T32 admin can update service price',
  $$update public.services set rate = 40.00 where id = '00000000-0000-0000-0000-00000000005a'$$);
select tests.check('T33 historical order still uses 35.00 after the price change',
  (select applied_rate from public.order_services
   where order_id = current_setting('test.order1')::uuid
     and service_id = '00000000-0000-0000-0000-00000000005a') = 35.00);
select tests.expect_error('T34 admin cannot change their own role (lock-out protection)',
  $$update public.profiles set role = 'customer' where id = auth.uid()$$);
reset role;

-- -----------------------------------------------------------------------------
-- Staff before assignment
-- -----------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-0000000000b1');
select tests.check('T35 staff cannot see unassigned orders',
  (select count(*) from public.orders) = 0);
select tests.expect_error('T36 staff cannot accept an order (admin only)',
  format($$select public.update_order_status(%L, 'accepted')$$, current_setting('test.order1')));
select tests.expect_error('T37 staff cannot assign orders',
  format($$insert into public.order_assignments (order_id, staff_id) values (%L, auth.uid())$$, current_setting('test.order1')));
reset role;

-- Admin accepts and assigns staff 1
select tests.login('00000000-0000-0000-0000-0000000000a1');
select tests.expect_ok('T38 admin accepts the order',
  format($$select public.update_order_status(%L, 'accepted', 'Capacity available')$$, current_setting('test.order1')));
select tests.expect_ok('T39 admin assigns staff 1',
  format($$insert into public.order_assignments (order_id, staff_id, task) values (%L, '00000000-0000-0000-0000-0000000000b1', 'processing')$$, current_setting('test.order1')));
select tests.expect_error('T40 a customer account cannot be assigned as staff',
  format($$insert into public.order_assignments (order_id, staff_id, task) values (%L, '00000000-0000-0000-0000-0000000000c2', 'intake')$$, current_setting('test.order1')));
reset role;

-- -----------------------------------------------------------------------------
-- Staff 2 (not assigned) still sees nothing
-- -----------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-0000000000b2');
select tests.check('T41 unassigned staff still sees 0 orders',
  (select count(*) from public.orders) = 0);
select tests.check('T42 unassigned staff cannot update the order (0 rows)',
  tests.row_count(format($$update public.orders set estimated_completion = now() where id = %L$$, current_setting('test.order1'))) = 0);
reset role;

-- -----------------------------------------------------------------------------
-- Staff 1 processes the order
-- -----------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-0000000000b1');
select tests.check('T43 assigned staff sees the order and the customer''s profile',
  (select count(*) from public.orders) = 1
  and exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000c1'));
select tests.check('T44 staff cannot see unrelated customer profiles',
  not exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000c2'));
select tests.expect_ok('T45 staff marks laundry received',
  format($$select public.update_order_status(%L, 'received')$$, current_setting('test.order1')));
select tests.expect_error('T46 cannot mark inspected before recording intake',
  format($$select public.update_order_status(%L, 'inspected')$$, current_setting('test.order1')));
select tests.expect_ok('T47 staff records bag intake',
  format($$insert into public.laundry_intakes (order_id, bag_label, weight_kg, item_count, inspection_notes, received_by)
           values (%L, 'BAG-1', 6.4, 30, 'One shirt has a small tear', '00000000-0000-0000-0000-0000000000a1')$$,
         current_setting('test.order1')));
select tests.check('T48 received_by is the real staff member, not the faked id',
  (select received_by from public.laundry_intakes where order_id = current_setting('test.order1')::uuid)
  = '00000000-0000-0000-0000-0000000000b1');
select tests.expect_ok('T48b staff corrects the bag weight (6.2 → 6.4 kg)',
  format($$update public.laundry_intakes set weight_kg = 6.2 where order_id = %L$$, current_setting('test.order1')));
select tests.expect_ok('T48c second correction back to 6.4 kg',
  format($$update public.laundry_intakes set weight_kg = 6.4 where order_id = %L$$, current_setting('test.order1')));
select tests.check('T48d every correction keeps the previous values in the intake history',
  (select count(*) from public.laundry_intake_revisions where order_id = current_setting('test.order1')::uuid) = 2
  and (select (previous_values ->> 'weight_kg')::numeric from public.laundry_intake_revisions
       where order_id = current_setting('test.order1')::uuid order by id limit 1) = 6.4);
select tests.expect_error('T48e intake history cannot be edited from the website',
  format($$delete from public.laundry_intake_revisions where order_id = %L$$, current_setting('test.order1')));
select tests.expect_error('T49 cannot mark inspected before confirming quantities',
  format($$select public.update_order_status(%L, 'inspected')$$, current_setting('test.order1')));
select tests.expect_error('T50 staff cannot change the price of a line',
  format($$update public.order_services set applied_rate = 1 where order_id = %L$$, current_setting('test.order1')));
select tests.expect_error('T51 staff cannot give discounts',
  format($$update public.orders set discount_amount = 10 where id = %L$$, current_setting('test.order1')));
select tests.expect_ok('T52 staff confirms the actual weight (6.4 kg)',
  format($$update public.order_services set confirmed_quantity = 6.4
           where order_id = %L and service_id = '00000000-0000-0000-0000-00000000005a'$$, current_setting('test.order1')));
select tests.check('T53 final total recalculated: 6.4 × 35 = 224 + 50 = 274.00',
  (select total_due from public.order_financials where order_id = current_setting('test.order1')::uuid) = 274.00);
select tests.expect_ok('T54 staff: received → inspected',
  format($$select public.update_order_status(%L, 'inspected')$$, current_setting('test.order1')));
select tests.expect_ok('T55 staff: inspected → processing',
  format($$select public.update_order_status(%L, 'processing', 'Washing started')$$, current_setting('test.order1')));
select tests.expect_ok('T55b staff records the washing step',
  format($$insert into public.order_processing_updates (order_id, stage, notes, recorded_by)
           values (%L, 'washing', 'Cold wash', '00000000-0000-0000-0000-0000000000a1')$$, current_setting('test.order1')));
select tests.check('T55c processing step is stamped with the real staff member',
  (select recorded_by from public.order_processing_updates where order_id = current_setting('test.order1')::uuid)
  = '00000000-0000-0000-0000-0000000000b1');
select tests.expect_error('T55d processing steps cannot be deleted',
  format($$delete from public.order_processing_updates where order_id = %L$$, current_setting('test.order1')));
select tests.expect_error('T55e unknown processing stage is rejected',
  format($$insert into public.order_processing_updates (order_id, stage) values (%L, 'teleporting')$$, current_setting('test.order1')));
select tests.expect_ok('T56 staff puts order on hold with a reason',
  format($$select public.update_order_status(%L, 'on_hold', null, 'Washer #2 broke down')$$, current_setting('test.order1')));
select tests.expect_error('T57 on-hold order must resume to the paused stage',
  format($$select public.update_order_status(%L, 'quality_check')$$, current_setting('test.order1')));
select tests.expect_ok('T58 staff resumes to processing',
  format($$select public.update_order_status(%L, 'processing', 'Machine fixed')$$, current_setting('test.order1')));
select tests.expect_error('T58b processing steps are refused outside processing (on hold earlier, now checked in QC)',
  format($$select public.update_order_status(%1$L, 'quality_check');
           insert into public.order_processing_updates (order_id, stage) values (%1$L, 'drying')$$, current_setting('test.order1')));
select tests.expect_ok('T59 staff: processing → quality_check',
  format($$select public.update_order_status(%L, 'quality_check')$$, current_setting('test.order1')));
select tests.expect_error('T59b cannot mark ready without a passing quality check',
  format($$select public.update_order_status(%L, 'ready_for_pickup')$$, current_setting('test.order1')));
select tests.expect_error('T59c a failed checklist must describe the issue',
  format($$select public.complete_quality_check(%L, true, true, false, true, true, true, null)$$, current_setting('test.order1')));
select tests.expect_ok('T59d failed check with reprocess returns the order to processing',
  format($$select public.complete_quality_check(%L, true, true, false, true, true, true, 'Shirts not folded', true)$$,
         current_setting('test.order1')));
select tests.check('T59e order is back in processing and the failed check is stored',
  (select status = 'processing' from public.orders where id = current_setting('test.order1')::uuid)
  and (select count(*) from public.quality_checks where order_id = current_setting('test.order1')::uuid and not passed) = 1);
select tests.expect_ok('T59f passing checklist moves the order to ready_for_pickup',
  format($$select public.update_order_status(%1$L, 'quality_check');
           select public.complete_quality_check(%1$L, true, true, true, true, true, true)$$, current_setting('test.order1')));
select tests.check('T59g order is ready for pickup',
  (select status from public.orders where id = current_setting('test.order1')::uuid) = 'ready_for_pickup');
select tests.expect_error('T60 cannot release while unpaid',
  format($$select public.update_order_status(%L, 'released')$$, current_setting('test.order1')));
select tests.expect_error('T61 staff cannot record payments',
  format($$insert into public.payments (order_id, amount, method) values (%L, 274, 'cash')$$, current_setting('test.order1')));
select tests.check('T62 staff gets 0 rows from the revenue view',
  (select count(*) from public.daily_revenue) = 0);
select tests.expect_error('T63 staff cannot call the admin dashboard function',
  $$select public.get_admin_dashboard_summary()$$);
select tests.check('T64 staff dashboard summary counts the assigned order',
  (public.get_staff_dashboard_summary() ->> 'ready')::int = 1);
reset role;

-- -----------------------------------------------------------------------------
-- Payments
-- -----------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-0000000000c1');
select tests.expect_ok('T65 customer submits a GCash reference (pending)',
  format($$insert into public.payments (order_id, amount, method, reference_no) values (%L, 100, 'gcash', 'GC-TEST-0001')$$,
         current_setting('test.order1')));
select tests.check('T66 customer payment stays pending until verified',
  (select payment_status from public.order_financials where order_id = current_setting('test.order1')::uuid) = 'unpaid');
select tests.check('T67 customer cannot verify their own payment (0 rows touched)',
  tests.row_count(format($$update public.payments set status = 'verified' where order_id = %L$$, current_setting('test.order1'))) = 0);
reset role;

select tests.login('00000000-0000-0000-0000-0000000000a1');
select tests.expect_ok('T68 admin verifies the GCash payment',
  format($$update public.payments set status = 'verified' where order_id = %L and reference_no = 'GC-TEST-0001'$$,
         current_setting('test.order1')));
select tests.check('T69 order is now partially paid with balance 174.00',
  (select payment_status = 'partially_paid' and balance = 174.00
   from public.order_financials where order_id = current_setting('test.order1')::uuid));
select tests.expect_error('T70 over-payment is blocked',
  format($$insert into public.payments (order_id, amount, method, status) values (%L, 500, 'cash', 'verified')$$,
         current_setting('test.order1')));
select tests.expect_error('T71 the same GCash reference cannot be used twice',
  format($$insert into public.payments (order_id, amount, method, reference_no) values (%L, 10, 'gcash', 'GC-TEST-0001')$$,
         current_setting('test.order1')));
select tests.expect_ok('T72 admin records the cash balance',
  format($$insert into public.payments (order_id, amount, method, status) values (%L, 174, 'cash', 'verified')$$,
         current_setting('test.order1')));
select tests.check('T73 order is now paid',
  (select payment_status from public.order_financials where order_id = current_setting('test.order1')::uuid) = 'paid');
select tests.expect_error('T74 verified payments cannot be edited',
  format($$update public.payments set amount = 1 where order_id = %L$$, current_setting('test.order1')));
-- Compared with an independent sum so the test also passes on a database that already has data.
select tests.check('T75 admin dashboard returns real totals (revenue today includes the 274 just paid)',
  (public.get_admin_dashboard_summary() ->> 'revenue_today')::numeric
    = (select coalesce(sum(case when payment_type = 'payment' then amount else -amount end), 0)
       from public.payments
       where status = 'verified' and (paid_at at time zone 'Asia/Manila')::date = (now() at time zone 'Asia/Manila')::date)
  and (public.get_admin_dashboard_summary() ->> 'revenue_today')::numeric >= 274);
reset role;

select tests.login('00000000-0000-0000-0000-0000000000b1');
select tests.expect_ok('T76 staff releases the paid order',
  format($$select public.update_order_status(%L, 'released', 'Claimed by customer')$$, current_setting('test.order1')));
reset role;

select tests.login('00000000-0000-0000-0000-0000000000a1');
select tests.expect_error('T77 released orders are read-only, even for admin',
  format($$update public.orders set discount_amount = 5 where id = %L$$, current_setting('test.order1')));
select tests.expect_ok('T78 admin can refund part of a payment',
  format($$insert into public.payments (order_id, payment_type, amount, method, status, notes)
           values (%L, 'refund', 20, 'cash', 'verified', 'Damaged shirt compensation')$$, current_setting('test.order1')));
select tests.expect_error('T79 refund larger than amount paid is blocked',
  format($$insert into public.payments (order_id, payment_type, amount, method, status)
           values (%L, 'refund', 1000, 'cash', 'verified', 'Too much')$$, current_setting('test.order1')));
select tests.expect_error('T79b a refund must state its reason',
  format($$insert into public.payments (order_id, payment_type, amount, method, status)
           values (%L, 'refund', 5, 'cash', 'verified')$$, current_setting('test.order1')));
reset role;

-- -----------------------------------------------------------------------------
-- History and notifications
-- -----------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-0000000000c1');
select tests.check('T80 customer sees full status history (12 entries) with who changed it',
  (select count(*) from public.order_status_logs where order_id = current_setting('test.order1')::uuid) = 12
  and (select count(*) from public.order_status_logs
       where order_id = current_setting('test.order1')::uuid and changed_by is null) = 0);
select tests.check('T81 customer received milestone notifications',
  (select count(*) from public.notifications) >= 5);
select tests.expect_ok('T82 customer can mark notifications as read',
  $$update public.notifications set is_read = true$$);
select tests.expect_error('T83 customer cannot edit notification text',
  $$update public.notifications set title = 'Free laundry!'$$);
select tests.expect_error('T84 customer cannot create notifications',
  $$insert into public.notifications (recipient_id, title, message) values (auth.uid(), 'x', 'y')$$);

-- Customer cancels a second order (needs a reason)
select set_config('test.order2', (public.place_order(
  '22222222-2222-2222-2222-222222222222',
  '[{"service_id":"00000000-0000-0000-0000-00000000005a","estimated_quantity":3}]'::jsonb)).id::text, true);
select tests.expect_error('T85 cancelling requires a reason',
  format($$select public.update_order_status(%L, 'cancelled')$$, current_setting('test.order2')));
select tests.expect_ok('T86 customer cancels own submitted order with a reason',
  format($$select public.update_order_status(%L, 'cancelled', null, 'Changed my mind')$$, current_setting('test.order2')));
select tests.expect_error('T87 cancelled order cannot be reopened by the customer',
  format($$select public.update_order_status(%L, 'submitted')$$, current_setting('test.order2')));
reset role;

select tests.login('00000000-0000-0000-0000-0000000000a1');
select tests.expect_error('T88 service used in an order cannot be deleted (FK RESTRICT)',
  $$delete from public.services where id = '00000000-0000-0000-0000-00000000005a'$$);
select tests.expect_ok('T89 admin can delete a cancelled order with no payments',
  format($$delete from public.orders where id = %L$$, current_setting('test.order2')));
select tests.check('T90 admin cannot delete a released order (0 rows touched)',
  tests.row_count(format($$delete from public.orders where id = %L$$, current_setting('test.order1'))) = 0);
reset role;


-- -----------------------------------------------------------------------------
-- PART 2: processing visibility, notifications, settings, delivery, schedule
-- -----------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-0000000000c1');
select tests.check('X01 customer sees the processing steps of their order',
  (select count(*) from public.order_processing_updates where order_id = current_setting('test.order1')::uuid) = 1);
select tests.check('X02 customer cannot read internal quality checks',
  (select count(*) from public.quality_checks) = 0);
select tests.expect_error('X03 customer cannot record processing steps',
  format($$insert into public.order_processing_updates (order_id, stage) values (%L, 'drying')$$, current_setting('test.order1')));
select tests.check('X04 customer got typed notifications: processing update, payment received, payment reminder',
  exists (select 1 from public.notifications where type = 'processing')
  and exists (select 1 from public.notifications where type = 'payment' and title = 'Payment received')
  and exists (select 1 from public.notifications where type = 'payment' and title = 'Payment reminder'));
select tests.check('X05 customer cannot change shop settings (0 rows touched)',
  tests.row_count($$update public.shop_settings set shop_name = 'Hacked'$$) = 0);
select tests.expect_error('X06 delivery is refused while the shop has it disabled',
  $$select public.place_order(gen_random_uuid(), '[{"service_id":"00000000-0000-0000-0000-00000000005a","estimated_quantity":3}]',
     'delivery', 'Blk 1 Lot 2, Sample St.')$$);
select tests.expect_error('X07 a schedule in the past is refused',
  $$select public.place_order(gen_random_uuid(), '[{"service_id":"00000000-0000-0000-0000-00000000005a","estimated_quantity":3}]',
     'pickup', null, now() - interval '1 hour')$$);
select tests.expect_error('X08 a schedule outside opening hours is refused',
  $$select public.place_order(gen_random_uuid(), '[{"service_id":"00000000-0000-0000-0000-00000000005a","estimated_quantity":3}]',
     'pickup', null, (((now() at time zone 'Asia/Manila')::date + 1) + time '23:00') at time zone 'Asia/Manila')$$);
select tests.check('X09 available time slots are listed for tomorrow',
  (select count(*) from public.get_schedule_slots((now() at time zone 'Asia/Manila')::date + 1)) > 0);
reset role;

select tests.login_anon();
select tests.check('X10 visitors can read the shop settings',
  (select count(*) from public.shop_settings) = 1);
select tests.expect_error('X11 visitors cannot list time slots',
  $$select * from public.get_schedule_slots(current_date + 1)$$);
reset role;

select tests.login('00000000-0000-0000-0000-0000000000b1');
select tests.check('X12 staff cannot change shop settings (0 rows touched)',
  tests.row_count($$update public.shop_settings set delivery_fee = 0$$) = 0);
select tests.expect_error('X13 staff cannot open the admin report',
  $$select public.get_admin_report(current_date - 7, current_date)$$);
select tests.check('X14 staff can read the quality checks of their assigned order',
  (select count(*) from public.quality_checks where order_id = current_setting('test.order1')::uuid) = 2);
reset role;

select tests.login('00000000-0000-0000-0000-0000000000a1');
select tests.expect_ok('X15 admin enables delivery with a PHP 60 fee and 1 order per slot',
  $$update public.shop_settings set delivery_enabled = true, delivery_fee = 60, max_orders_per_slot = 1$$);
select tests.check('X16 admin report returns real totals for today',
  (public.get_admin_report(current_date - 1, current_date + 1) -> 'totals' ->> 'orders')::int >= 1);
reset role;

select tests.login('00000000-0000-0000-0000-0000000000c1');
select tests.expect_error('X17 delivery without an address is refused',
  $$select public.place_order(gen_random_uuid(), '[{"service_id":"00000000-0000-0000-0000-00000000005a","estimated_quantity":3}]',
     'delivery')$$);
select set_config('test.order3', (public.place_order(
  '33333333-3333-3333-3333-333333333333',
  '[{"service_id":"00000000-0000-0000-0000-00000000005a","estimated_quantity":3}]'::jsonb,
  'delivery', 'Blk 1 Lot 2, Sample St.')).id::text, true);
select tests.check('X18 delivery fee comes from the settings and is added to the total (150 + 60)',
  (select delivery_fee = 60 and total_due = 210 from public.order_financials
   where order_id = current_setting('test.order3')::uuid));
select tests.expect_error('X19 a fully booked slot is refused',
  $$select public.place_order(gen_random_uuid(), '[{"service_id":"00000000-0000-0000-0000-00000000005a","estimated_quantity":3}]',
     'pickup', null, (((now() at time zone 'Asia/Manila')::date + 1) + time '10:00') at time zone 'Asia/Manila')$$);
select tests.check('X20 customer cannot set their own delivery fee (recomputed from settings)',
  tests.row_count(format($$update public.orders set delivery_fee = 0 where id = %L$$, current_setting('test.order3'))) = 1
  and (select delivery_fee from public.orders where id = current_setting('test.order3')::uuid) = 60);
reset role;

-- -----------------------------------------------------------------------------
-- REPORT (raised as an error on purpose so everything above is rolled back)
-- -----------------------------------------------------------------------------
select tests.logout();
reset role;

do $$
declare
  v_report text;
begin
  select format(E'TEST REPORT: passed=%s failed=%s\n%s',
                count(*) filter (where passed),
                count(*) filter (where not passed),
                string_agg(case when passed then 'PASS ' else 'FAIL ' end || label
                           || case when not passed then ' -> ' || coalesce(detail, '') else '' end,
                           E'\n' order by id))
  into v_report
  from tests.results;
  raise exception '%', v_report;
end $$;

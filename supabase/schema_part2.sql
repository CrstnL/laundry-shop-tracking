-- =============================================================================
--  LAUNDRY SHOP ORDER AND TRACKING SYSTEM — PART 2 DATABASE ADDITIONS
--  Run AFTER schema.sql and BEFORE seed.sql (or on an existing Part 1 database).
--
--  Part 2 adds what the user modules need, without replacing Part 1:
--    1. shop_settings            — editable shop name, contacts, booking rules
--    2. order_processing_updates — washing / drying / folding … steps by staff
--    3. quality_checks           — the 6-point checklist before release
--    4. laundry_intake_revisions — history of corrected / deleted intake rows
--    5. New order columns        — collection method, delivery fee, preferences
--    6. Notification types, payment notifications, payment reminders
--    7. Schedule slots, quality-check RPC, reports RPC
--  Every new table has RLS enabled with policies at the end of this file.
-- =============================================================================


-- =============================================================================
-- 1. NEW TABLES
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1.1 shop_settings — exactly ONE row (id is always TRUE).
--     Contact details start as clearly marked SAMPLE values; the owner edits
--     them in Admin → Settings.
-- -----------------------------------------------------------------------------
create table public.shop_settings (
  id                         boolean primary key default true check (id),   -- single-row table
  shop_name                  text          not null default 'FreshFold Laundry'
                                           check (char_length(trim(shop_name)) between 2 and 80),
  tagline                    text          check (tagline is null or char_length(tagline) <= 160),
  about_text                 text          check (about_text is null or char_length(about_text) <= 1500),
  contact_phone              text          check (contact_phone is null or contact_phone ~ '^[0-9+() -]{7,20}$'),
  contact_email              text          check (contact_email is null or contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  address                    text          check (address is null or char_length(address) <= 300),
  facebook_url               text          check (facebook_url is null or facebook_url ~ '^https://'),
  instagram_url              text          check (instagram_url is null or instagram_url ~ '^https://'),
  logo_url                   text          check (logo_url is null or logo_url ~ '^https://'),
  contact_is_sample          boolean       not null default true,   -- shows a "sample information" note
  -- Booking rules
  pickup_enabled             boolean       not null default false,  -- shop collects laundry from the customer
  delivery_enabled           boolean       not null default false,  -- shop returns laundry to the customer
  delivery_fee               numeric(10,2) not null default 0 check (delivery_fee >= 0),
  min_lead_hours             integer       not null default 2  check (min_lead_hours between 0 and 168),
  booking_days_ahead         integer       not null default 14 check (booking_days_ahead between 1 and 60),
  slot_minutes               integer       not null default 60 check (slot_minutes in (30, 60, 90, 120)),
  max_orders_per_slot        integer       not null default 5  check (max_orders_per_slot between 1 and 100),
  -- In-app notification settings
  notify_processing_updates  boolean       not null default true,
  notify_payment_updates     boolean       not null default true,
  updated_at                 timestamptz   not null default now()
);

comment on table public.shop_settings is 'Single-row table with editable shop details and booking rules.';

insert into public.shop_settings (id, tagline, about_text, contact_phone, contact_email, address)
values (true,
        'Fresh clothes. Hassle-free laundry.',
        'We are a neighborhood laundry shop offering wash and fold, full-service wash dry and iron, dry cleaning and special item care. Every order is weighed, inspected, tracked and quality-checked before release.',
        '0900 000 0000',
        'hello@example.com',
        'Sample address — update in Admin → Settings')
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 1.2 order_processing_updates — each processing step recorded by staff.
--     Append-only history (no UPDATE / DELETE from the website).
-- -----------------------------------------------------------------------------
create table public.order_processing_updates (
  id           bigint generated always as identity primary key,
  order_id     uuid        not null references public.orders (id) on delete cascade,
  stage        text        not null
                           check (stage in ('washing', 'drying', 'folding', 'ironing',
                                            'special_treatment', 'packaging')),
  notes        text        check (notes is null or char_length(notes) <= 500),
  recorded_by  uuid        references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);

create index order_processing_updates_order_idx on public.order_processing_updates (order_id, created_at);
create index order_processing_updates_recorded_by_idx on public.order_processing_updates (recorded_by);

-- -----------------------------------------------------------------------------
-- 1.3 quality_checks — the checklist completed before an order is released.
--     "passed" is computed by PostgreSQL: all six items must be checked.
-- -----------------------------------------------------------------------------
create table public.quality_checks (
  id              uuid primary key default gen_random_uuid(),
  order_id        uuid        not null references public.orders (id) on delete cascade,
  is_clean        boolean     not null,
  is_dry          boolean     not null,
  is_folded       boolean     not null,   -- folded or ironed as ordered
  items_checked   boolean     not null,   -- item count matches intake
  is_packaged     boolean     not null,
  label_attached  boolean     not null,   -- correct order label attached
  passed          boolean     generated always as
                    (is_clean and is_dry and is_folded and items_checked and is_packaged and label_attached) stored,
  issues          text        check (issues is null or char_length(issues) <= 1000),
  checked_by      uuid        references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),

  -- A failed check must explain what is wrong.
  constraint quality_checks_failed_needs_issues check (
    (is_clean and is_dry and is_folded and items_checked and is_packaged and label_attached)
    or char_length(trim(coalesce(issues, ''))) > 0)
);

create index quality_checks_order_idx on public.quality_checks (order_id, created_at);
create index quality_checks_checked_by_idx on public.quality_checks (checked_by);

-- -----------------------------------------------------------------------------
-- 1.4 laundry_intake_revisions — keeps the OLD values whenever an intake row
--     is corrected or deleted, so the original record is never lost.
--     intake_id has no FK on purpose: the history must survive a deletion.
-- -----------------------------------------------------------------------------
create table public.laundry_intake_revisions (
  id               bigint generated always as identity primary key,
  intake_id        uuid        not null,
  order_id         uuid        not null references public.orders (id) on delete cascade,
  action           text        not null check (action in ('updated', 'deleted')),
  previous_values  jsonb       not null,
  changed_by       uuid        references public.profiles (id) on delete set null,
  changed_at       timestamptz not null default now()
);

create index laundry_intake_revisions_order_idx on public.laundry_intake_revisions (order_id, changed_at);
create index laundry_intake_revisions_changed_by_idx on public.laundry_intake_revisions (changed_by);


-- =============================================================================
-- 2. CHANGES TO PART 1 TABLES (additive)
-- =============================================================================

-- 2.1 Orders: how laundry reaches the shop, preferences, delivery details.
alter table public.orders
  add column collection_method    text          not null default 'drop_off'
                                                check (collection_method in ('drop_off', 'pickup')),
  add column delivery_fee         numeric(10,2) not null default 0 check (delivery_fee >= 0),
  add column fragrance_preference text          check (fragrance_preference is null
                                                       or fragrance_preference in ('unscented', 'light', 'fresh', 'floral')),
  add column handling_notes       text          check (handling_notes is null or char_length(handling_notes) <= 500),
  add column estimated_bags       smallint      check (estimated_bags is null or estimated_bags between 1 and 50),
  add column recipient_name       text          check (recipient_name is null or char_length(recipient_name) <= 120),
  add column recipient_phone      text          check (recipient_phone is null or recipient_phone ~ '^[0-9+() -]{7,20}$');

comment on column public.orders.collection_method is 'drop_off = customer brings the laundry; pickup = shop collects it (if enabled in settings).';
comment on column public.orders.delivery_address  is 'Customer address used when the shop picks up and/or delivers.';
comment on column public.orders.delivery_fee      is 'Copied from shop_settings when pickup or delivery is chosen; admins may adjust.';

-- The address is now needed for shop pickup as well as delivery.
alter table public.orders drop constraint orders_delivery_needs_address;
alter table public.orders add constraint orders_address_needed
  check ((release_method <> 'delivery' and collection_method <> 'pickup') or delivery_address is not null);

create index orders_preferred_schedule_idx on public.orders (preferred_schedule) where status <> 'cancelled';
create index orders_estimated_completion_idx on public.orders (estimated_completion);

-- 2.2 Intake: separate field for stains / damage found during inspection.
alter table public.laundry_intakes
  add column damage_notes text check (damage_notes is null or char_length(damage_notes) <= 1000);

-- 2.3 Payments: a refund must always state its reason (stored in notes).
alter table public.payments add constraint payments_refund_needs_reason
  check (payment_type <> 'refund' or char_length(trim(coalesce(notes, ''))) > 0);

-- 2.4 Notifications: a type so the UI can show the right icon and filter.
alter table public.notifications
  add column type text not null default 'general'
             check (type in ('order', 'status', 'processing', 'payment', 'assignment', 'general'));

-- 2.5 Services: an icon name shown on service cards (no image uploads needed).
alter table public.services
  add column icon text not null default 'shirt'
             check (icon in ('shirt', 'washing-machine', 'sparkles', 'iron', 'bed', 'footprints',
                             'droplets', 'wind', 'zap', 'flower', 'package', 'shield'));


-- =============================================================================
-- 3. HELPER FUNCTIONS
-- =============================================================================

-- Amount due now includes the pickup/delivery fee.
create or replace function private.order_amount_due(p_order_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
           coalesce((select sum(os.line_total) from public.order_services os where os.order_id = p_order_id), 0)
           + coalesce((select o.delivery_fee - o.discount_amount from public.orders o where o.id = p_order_id), 0),
           0)::numeric(10,2);
$$;

-- Validates a customer's requested schedule against opening hours, booking
-- rules and slot capacity. SECURITY DEFINER so it can count every customer's
-- bookings without revealing who made them.
create or replace function private.validate_schedule(p_when timestamptz, p_ignore_order uuid default null)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s        public.shop_settings;
  h        public.operating_hours;
  v_local  timestamp := p_when at time zone 'Asia/Manila';
  v_today  date := (now() at time zone 'Asia/Manila')::date;
  v_booked integer;
begin
  select * into s from public.shop_settings where id;
  select * into h from public.operating_hours where day_of_week = extract(dow from v_local)::smallint;

  if p_when < now() + make_interval(hours => s.min_lead_hours) then
    raise exception 'Please choose a time at least % hour(s) from now.', s.min_lead_hours;
  end if;
  if v_local::date > v_today + s.booking_days_ahead then
    raise exception 'Bookings can only be made up to % days ahead.', s.booking_days_ahead;
  end if;
  if h.day_of_week is null or h.is_closed then
    raise exception 'The shop is closed on that day.';
  end if;
  if v_local::time < h.opens_at
     or v_local::time > h.closes_at - make_interval(mins => s.slot_minutes) then
    raise exception 'Please choose a time within opening hours (% to %).',
      to_char(h.opens_at, 'HH12:MI AM'), to_char(h.closes_at, 'HH12:MI AM');
  end if;
  if (extract(epoch from (v_local::time - h.opens_at)) / 60)::integer % s.slot_minutes <> 0 then
    raise exception 'Please choose one of the listed time slots.';
  end if;

  select count(*) into v_booked
  from public.orders o
  where o.preferred_schedule = p_when
    and o.status <> 'cancelled'
    and (p_ignore_order is null or o.id <> p_ignore_order);
  if v_booked >= s.max_orders_per_slot then
    raise exception 'That time slot is fully booked. Please choose another time.';
  end if;
end;
$$;


-- =============================================================================
-- 4. TRIGGERS
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 4.1 Orders (INSERT): pickup/delivery rules, fee and schedule checks.
--     Runs after orders_before_insert (triggers fire in name order).
-- -----------------------------------------------------------------------------
create or replace function private.orders_before_insert_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  s public.shop_settings;
begin
  if private.is_trusted_backend() then
    return new;
  end if;

  select * into s from public.shop_settings where id;

  if new.collection_method = 'pickup' and not s.pickup_enabled then
    raise exception 'Laundry pickup is not offered at the moment. Please choose drop-off.';
  end if;
  if new.release_method = 'delivery' and not s.delivery_enabled then
    raise exception 'Delivery is not offered at the moment. Please choose pickup at the shop.';
  end if;

  -- The fee always comes from the settings, never from the browser.
  new.delivery_fee := case when new.collection_method = 'pickup' or new.release_method = 'delivery'
                           then s.delivery_fee else 0 end;

  if private.current_app_role() = 'customer' and new.preferred_schedule is not null then
    perform private.validate_schedule(new.preferred_schedule);
  end if;
  return new;
end;
$$;

create trigger orders_before_insert_rules
  before insert on public.orders
  for each row execute function private.orders_before_insert_rules();

-- -----------------------------------------------------------------------------
-- 4.2 Orders (UPDATE): extra column rules, estimated completion, QC gate.
--     Runs after orders_before_update.
-- -----------------------------------------------------------------------------
create or replace function private.orders_before_update_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role    text := private.current_app_role();
  v_trusted boolean := private.is_trusted_backend();
  v_hours   integer;
  v_qc_from timestamptz;
  s         public.shop_settings;
begin
  if not v_trusted then
    if v_role = 'staff' and (
         new.collection_method <> old.collection_method
         or new.delivery_fee <> old.delivery_fee
         or new.fragrance_preference is distinct from old.fragrance_preference
         or new.handling_notes is distinct from old.handling_notes
         or new.estimated_bags is distinct from old.estimated_bags
         or new.recipient_name is distinct from old.recipient_name
         or new.recipient_phone is distinct from old.recipient_phone) then
      raise exception 'Staff can only update the status, hold reason and estimated completion.' using errcode = '42501';
    end if;

    if v_role = 'customer' then
      select * into s from public.shop_settings where id;
      if new.collection_method = 'pickup' and old.collection_method <> 'pickup' and not s.pickup_enabled then
        raise exception 'Laundry pickup is not offered at the moment.';
      end if;
      if new.release_method = 'delivery' and old.release_method <> 'delivery' and not s.delivery_enabled then
        raise exception 'Delivery is not offered at the moment.';
      end if;
      new.delivery_fee := case when new.collection_method = 'pickup' or new.release_method = 'delivery'
                               then s.delivery_fee else 0 end;
      if new.preferred_schedule is distinct from old.preferred_schedule and new.preferred_schedule is not null then
        perform private.validate_schedule(new.preferred_schedule, new.id);
      end if;
    end if;
  end if;

  if new.status <> old.status then
    -- When the shop accepts an order, promise a completion time based on the
    -- slowest service in the order (unless an admin already set one).
    if new.status = 'accepted' and new.estimated_completion is null then
      select max(sv.turnaround_hours) into v_hours
      from public.order_services os join public.services sv on sv.id = os.service_id
      where os.order_id = new.id;
      new.estimated_completion := greatest(now(), coalesce(new.preferred_schedule, now()))
                                  + make_interval(hours => coalesce(v_hours, 24));
    end if;

    -- Leaving quality check as "ready" requires a PASSED checklist recorded
    -- after the order last entered quality check.
    if old.status = 'quality_check' and new.status = 'ready_for_pickup' then
      select max(l.created_at) into v_qc_from
      from public.order_status_logs l
      where l.order_id = new.id and l.to_status = 'quality_check';
      if not exists (select 1 from public.quality_checks q
                     where q.order_id = new.id and q.passed
                       and q.created_at >= coalesce(v_qc_from, '-infinity'::timestamptz)) then
        raise exception 'Complete a passing quality check before marking the order ready.';
      end if;
    end if;
  end if;
  return new;
end;
$$;

create trigger orders_before_update_rules
  before update on public.orders
  for each row execute function private.orders_before_update_rules();

-- -----------------------------------------------------------------------------
-- 4.3 Orders (AFTER): status history + typed customer notifications.
--     Replaces the Part 1 version; adds a payment reminder when the laundry
--     is ready but not fully paid.
-- -----------------------------------------------------------------------------
create or replace function private.orders_after_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_remarks text := nullif(current_setting('app.status_remarks', true), '');
  v_title   text;
  v_message text;
  v_balance numeric;
begin
  if tg_op = 'INSERT' then
    insert into public.order_status_logs (order_id, from_status, to_status, changed_by, remarks)
    values (new.id, null, new.status, auth.uid(), coalesce(v_remarks, 'Order submitted'));

    insert into public.notifications (recipient_id, order_id, type, title, message)
    values (new.customer_id, new.id, 'order', 'Order received',
            'We received your order ' || new.reference_no || '. We will review it shortly.');
    return new;
  end if;

  if new.status is distinct from old.status then
    insert into public.order_status_logs (order_id, from_status, to_status, changed_by, remarks)
    values (new.id, old.status, new.status, auth.uid(),
            coalesce(v_remarks,
                     case new.status when 'cancelled' then new.cancel_reason
                                     when 'on_hold'  then new.hold_reason end));

    v_title := case new.status
      when 'accepted'         then 'Order accepted'
      when 'received'         then 'Laundry received'
      when 'inspected'        then 'Final weight recorded'
      when 'processing'       then 'Laundry in process'
      when 'ready_for_pickup' then case when new.release_method = 'delivery' then 'Ready for delivery' else 'Ready for pickup' end
      when 'out_for_delivery' then 'Out for delivery'
      when 'released'         then 'Order completed'
      when 'cancelled'        then 'Order cancelled'
      when 'on_hold'          then 'Order on hold'
    end;

    if v_title is not null then
      v_message := case new.status
        when 'accepted'         then 'Your order ' || new.reference_no || ' was accepted by the shop.'
        when 'received'         then 'We received your laundry for ' || new.reference_no || '.'
        when 'inspected'        then 'Your laundry for ' || new.reference_no || ' was weighed and inspected. Your final charge is now available.'
        when 'processing'       then 'Your laundry for ' || new.reference_no || ' is now being processed.'
        when 'ready_for_pickup' then 'Your laundry for ' || new.reference_no || ' is clean and ready.'
        when 'out_for_delivery' then 'Your laundry for ' || new.reference_no || ' is on its way.'
        when 'released'         then 'Order ' || new.reference_no || ' has been released. Thank you!'
        when 'cancelled'        then 'Order ' || new.reference_no || ' was cancelled. Reason: ' || coalesce(new.cancel_reason, '-')
        when 'on_hold'          then 'Order ' || new.reference_no || ' is on hold. Reason: ' || coalesce(new.hold_reason, '-')
      end;
      insert into public.notifications (recipient_id, order_id, type, title, message)
      values (new.customer_id, new.id, 'status', v_title, left(v_message, 500));
    end if;

    -- Payment reminder when the laundry is ready but money is still owed.
    if new.status = 'ready_for_pickup' then
      v_balance := private.order_amount_due(new.id) - private.order_net_paid(new.id);
      if v_balance > 0 then
        insert into public.notifications (recipient_id, order_id, type, title, message)
        values (new.customer_id, new.id, 'payment', 'Payment reminder',
                'Order ' || new.reference_no || ' has a remaining balance of PHP '
                || to_char(v_balance, 'FM999,999,990.00') || '. Please settle it at release.');
      end if;
    end if;
  end if;

  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4.4 Assignment notification (now typed).
-- -----------------------------------------------------------------------------
create or replace function private.order_assignments_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (recipient_id, order_id, type, title, message)
  select new.staff_id, new.order_id, 'assignment', 'New assignment',
         'You were assigned to ' || replace(new.task, '_', ' ') || ' for order ' || o.reference_no || '.'
  from public.orders o where o.id = new.order_id;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4.5 Payments: notify the customer when money is verified, refunded or rejected.
-- -----------------------------------------------------------------------------
create or replace function private.payments_after_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_text  text;
begin
  if not (select s.notify_payment_updates from public.shop_settings s where s.id) then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.status = old.status then
    return new;
  end if;
  if new.status = 'pending' then
    return new;
  end if;

  select * into v_order from public.orders where id = new.order_id;
  v_text := 'PHP ' || to_char(new.amount, 'FM999,999,990.00');

  insert into public.notifications (recipient_id, order_id, type, title, message)
  values (v_order.customer_id, v_order.id, 'payment',
          case when new.status = 'rejected' then 'Payment not accepted'
               when new.payment_type = 'refund' then 'Refund issued'
               else 'Payment received' end,
          case when new.status = 'rejected' then 'A payment of ' || v_text || ' for ' || v_order.reference_no || ' could not be verified.'
               when new.payment_type = 'refund' then 'A refund of ' || v_text || ' was issued for ' || v_order.reference_no || '.'
               else 'We received your payment of ' || v_text || ' for ' || v_order.reference_no || '.' end);
  return new;
end;
$$;

create trigger payments_after_write
  after insert or update of status on public.payments
  for each row execute function private.payments_after_write();

-- -----------------------------------------------------------------------------
-- 4.6 Processing updates: only while processing; stamp the staff member; notify.
-- -----------------------------------------------------------------------------
create or replace function private.processing_updates_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_trusted_backend() then
    return new;
  end if;
  if (select o.status from public.orders o where o.id = new.order_id) <> 'processing' then
    raise exception 'Processing steps can only be recorded while the order is in processing.';
  end if;
  new.recorded_by := auth.uid();
  new.created_at  := now();
  return new;
end;
$$;

create trigger processing_updates_before_insert
  before insert on public.order_processing_updates
  for each row execute function private.processing_updates_before_insert();

create or replace function private.processing_updates_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  if not (select s.notify_processing_updates from public.shop_settings s where s.id) then
    return new;
  end if;
  select * into v_order from public.orders where id = new.order_id;
  insert into public.notifications (recipient_id, order_id, type, title, message)
  values (v_order.customer_id, v_order.id, 'processing', 'Laundry update',
          'Order ' || v_order.reference_no || ': '
          || case new.stage
               when 'washing'           then 'washing has been completed.'
               when 'drying'            then 'drying has been completed.'
               when 'folding'           then 'folding has been completed.'
               when 'ironing'           then 'ironing has been completed.'
               when 'special_treatment' then 'special treatment has been completed.'
               when 'packaging'         then 'your laundry has been packed.'
             end);
  return new;
end;
$$;

create trigger processing_updates_after_insert
  after insert on public.order_processing_updates
  for each row execute function private.processing_updates_after_insert();

-- -----------------------------------------------------------------------------
-- 4.7 Quality checks: only during quality_check; stamp the checker.
-- -----------------------------------------------------------------------------
create or replace function private.quality_checks_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_trusted_backend() then
    return new;
  end if;
  if (select o.status from public.orders o where o.id = new.order_id) <> 'quality_check' then
    raise exception 'A quality check can only be recorded while the order is in quality check.';
  end if;
  new.checked_by := auth.uid();
  new.created_at := now();
  return new;
end;
$$;

create trigger quality_checks_before_insert
  before insert on public.quality_checks
  for each row execute function private.quality_checks_before_insert();

-- -----------------------------------------------------------------------------
-- 4.8 Intake history: copy the old row before any correction or deletion.
-- -----------------------------------------------------------------------------
create or replace function private.laundry_intakes_keep_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.laundry_intake_revisions (intake_id, order_id, action, previous_values, changed_by)
  values (old.id, old.order_id,
          case tg_op when 'DELETE' then 'deleted' else 'updated' end,
          to_jsonb(old), auth.uid());
  return case tg_op when 'DELETE' then old else new end;
end;
$$;

create trigger laundry_intakes_keep_history
  after update or delete on public.laundry_intakes
  for each row execute function private.laundry_intakes_keep_history();

-- updated_at for settings
create trigger shop_settings_set_updated_at
  before update on public.shop_settings
  for each row execute function private.set_updated_at();


-- =============================================================================
-- 5. APPLICATION FUNCTIONS AND VIEWS
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 5.1 place_order — Part 1 version plus collection method and preferences.
--     (Dropped and re-created because new parameters were added.)
-- -----------------------------------------------------------------------------
drop function if exists public.place_order(uuid, jsonb, text, text, timestamptz, text, uuid);

create or replace function public.place_order(
  p_client_request_id    uuid,
  p_items                jsonb,
  p_release_method       text        default 'pickup',
  p_delivery_address     text        default null,
  p_preferred_schedule   timestamptz default null,
  p_special_instructions text        default null,
  p_customer_id          uuid        default null,      -- staff/admin walk-in orders only
  p_collection_method    text        default 'drop_off',
  p_fragrance_preference text        default null,
  p_handling_notes       text        default null,
  p_estimated_bags       integer     default null,
  p_recipient_name       text        default null,
  p_recipient_phone      text        default null
)
returns public.orders
language plpgsql
set search_path = ''
as $$
declare
  v_customer uuid := coalesce(p_customer_id, auth.uid());
  v_order    public.orders;
  v_item     jsonb;
begin
  if auth.uid() is null then
    raise exception 'You must be logged in to place an order.' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Select at least one service.';
  end if;

  -- Duplicate submission? Return the existing order.
  select * into v_order from public.orders
  where customer_id = v_customer and client_request_id = p_client_request_id;
  if found then
    return v_order;
  end if;

  insert into public.orders (customer_id, client_request_id, release_method, collection_method,
                             delivery_address, preferred_schedule, special_instructions,
                             fragrance_preference, handling_notes, estimated_bags,
                             recipient_name, recipient_phone)
  values (v_customer, p_client_request_id, coalesce(p_release_method, 'pickup'),
          coalesce(p_collection_method, 'drop_off'),
          nullif(trim(p_delivery_address), ''), p_preferred_schedule,
          nullif(trim(p_special_instructions), ''),
          nullif(trim(p_fragrance_preference), ''), nullif(trim(p_handling_notes), ''), p_estimated_bags,
          nullif(trim(p_recipient_name), ''), nullif(trim(p_recipient_phone), ''))
  returning * into v_order;

  for v_item in select * from jsonb_array_elements(p_items) loop
    insert into public.order_services (order_id, service_id, pricing_unit, estimated_quantity, notes)
    values (v_order.id,
            (v_item ->> 'service_id')::uuid,
            'per_kg',                              -- placeholder; trigger overwrites with the real unit
            nullif(v_item ->> 'estimated_quantity', '')::numeric,
            nullif(trim(v_item ->> 'notes'), ''));
  end loop;

  if not exists (select 1 from public.order_services os
                 join public.services s on s.id = os.service_id
                 where os.order_id = v_order.id and s.category = 'main') then
    raise exception 'An order needs at least one main laundry service (add-ons alone are not enough).';
  end if;

  return v_order;
exception
  when unique_violation then
    select * into v_order from public.orders
    where customer_id = v_customer and client_request_id = p_client_request_id;
    if found then return v_order; end if;
    raise;
end;
$$;

-- -----------------------------------------------------------------------------
-- 5.2 complete_quality_check — record the checklist and move the order on,
--     in ONE transaction. SECURITY INVOKER: RLS + triggers still apply.
--       all items checked          → ready_for_pickup
--       not passed, p_reprocess    → back to processing
--       not passed, no reprocess   → stays in quality_check (issue reported)
-- -----------------------------------------------------------------------------
create or replace function public.complete_quality_check(
  p_order_id       uuid,
  p_is_clean       boolean,
  p_is_dry         boolean,
  p_is_folded      boolean,
  p_items_checked  boolean,
  p_is_packaged    boolean,
  p_label_attached boolean,
  p_issues         text    default null,
  p_reprocess      boolean default false
)
returns public.quality_checks
language plpgsql
set search_path = ''
as $$
declare
  v_check public.quality_checks;
begin
  insert into public.quality_checks (order_id, is_clean, is_dry, is_folded, items_checked,
                                     is_packaged, label_attached, issues)
  values (p_order_id, p_is_clean, p_is_dry, p_is_folded, p_items_checked,
          p_is_packaged, p_label_attached, nullif(trim(p_issues), ''))
  returning * into v_check;

  if v_check.passed then
    perform public.update_order_status(p_order_id, 'ready_for_pickup', 'Quality check passed');
  elsif p_reprocess then
    perform public.update_order_status(p_order_id, 'processing',
                                       left('Returned for reprocessing: ' || v_check.issues, 500));
  end if;
  return v_check;
end;
$$;

-- -----------------------------------------------------------------------------
-- 5.3 get_schedule_slots — available drop-off/pickup slots for one day.
--     Shows only counts, never who booked them.
-- -----------------------------------------------------------------------------
create or replace function public.get_schedule_slots(p_date date)
returns table (slot_start timestamptz, booked integer, capacity integer, is_available boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.shop_settings;
  h public.operating_hours;
begin
  if auth.uid() is null then
    raise exception 'Please log in to see available time slots.' using errcode = '42501';
  end if;
  select * into s from public.shop_settings where id;
  select * into h from public.operating_hours where day_of_week = extract(dow from p_date)::smallint;
  if h.day_of_week is null or h.is_closed
     or p_date > (now() at time zone 'Asia/Manila')::date + s.booking_days_ahead then
    return;
  end if;

  return query
  with slots as (
    select (gs at time zone 'Asia/Manila') as start_at
    from generate_series(p_date + h.opens_at,
                         p_date + h.closes_at - make_interval(mins => s.slot_minutes),
                         make_interval(mins => s.slot_minutes)) gs
  )
  select sl.start_at,
         (select count(*)::integer from public.orders o
           where o.preferred_schedule = sl.start_at and o.status <> 'cancelled'),
         s.max_orders_per_slot,
         sl.start_at >= now() + make_interval(hours => s.min_lead_hours)
           and (select count(*) from public.orders o
                 where o.preferred_schedule = sl.start_at and o.status <> 'cancelled') < s.max_orders_per_slot
  from slots sl
  order by sl.start_at;
end;
$$;

-- -----------------------------------------------------------------------------
-- 5.4 VIEW order_financials — re-created to include the delivery fee.
-- -----------------------------------------------------------------------------
drop view if exists public.order_financials;

create view public.order_financials
with (security_invoker = true)
as
with lines as (
  select os.order_id,
         sum(os.line_total)                  as subtotal,
         bool_or(os.line_total is null)      as has_unpriced_items
  from public.order_services os
  group by os.order_id
),
money as (
  select p.order_id,
         sum(p.amount) filter (where p.payment_type = 'payment' and p.status = 'verified') as amount_paid,
         sum(p.amount) filter (where p.payment_type = 'refund'  and p.status = 'verified') as amount_refunded,
         sum(p.amount) filter (where p.payment_type = 'payment' and p.status = 'pending')  as amount_pending
  from public.payments p
  group by p.order_id
),
calc as (
  select o.id                                        as order_id,
         o.reference_no,
         o.customer_id,
         o.status                                    as order_status,
         coalesce(l.subtotal, 0)::numeric(10,2)      as subtotal,
         o.delivery_fee,
         o.discount_amount,
         greatest(coalesce(l.subtotal, 0) + o.delivery_fee - o.discount_amount, 0)::numeric(10,2) as total_due,
         coalesce(m.amount_paid, 0)::numeric(10,2)     as amount_paid,
         coalesce(m.amount_refunded, 0)::numeric(10,2) as amount_refunded,
         coalesce(m.amount_pending, 0)::numeric(10,2)  as amount_pending_verification,
         coalesce(l.has_unpriced_items, false)        as has_unpriced_items,
         o.created_at
  from public.orders o
  left join lines l on l.order_id = o.id
  left join money m on m.order_id = o.id
)
select c.*,
       (c.amount_paid - c.amount_refunded)::numeric(10,2)                              as net_paid,
       greatest(c.total_due - (c.amount_paid - c.amount_refunded), 0)::numeric(10,2)  as balance,
       case
         when c.amount_refunded > 0 and c.amount_paid - c.amount_refunded <= 0 then 'refunded'
         when c.amount_paid - c.amount_refunded <= 0                           then 'unpaid'
         when c.amount_paid - c.amount_refunded < c.total_due                  then 'partially_paid'
         else 'paid'
       end                                                                      as payment_status
from calc c;

comment on view public.order_financials is 'Per-order subtotal, delivery fee, total due, payments, balance and derived payment status.';

-- -----------------------------------------------------------------------------
-- 5.5 get_admin_dashboard_summary — Part 1 KPIs plus total/completed orders
--     and staff workload.
-- -----------------------------------------------------------------------------
create or replace function public.get_admin_dashboard_summary(
  p_from date default null,
  p_to   date default null
)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Manila')::date;
  v_from  date := coalesce(p_from, date_trunc('month', v_today)::date);
  v_to    date := coalesce(p_to, v_today);
  v_result jsonb;
begin
  if not private.is_admin() then
    raise exception 'Only administrators can view the dashboard summary.' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'period',              jsonb_build_object('from', v_from, 'to', v_to),
    'total_orders',        (select count(*) from public.orders),
    'completed_orders',    (select count(*) from public.orders o where o.status = 'released'),
    'orders_in_period',    (select count(*) from public.orders o
                            where (o.created_at at time zone 'Asia/Manila')::date between v_from and v_to),
    'orders_today',        (select count(*) from public.orders o
                            where (o.created_at at time zone 'Asia/Manila')::date = v_today),
    'pending_acceptance',  (select count(*) from public.orders o where o.status = 'submitted'),
    'in_process',          (select count(*) from public.orders o
                            where o.status in ('accepted', 'received', 'inspected', 'processing', 'quality_check')),
    'ready_for_release',   (select count(*) from public.orders o where o.status in ('ready_for_pickup', 'out_for_delivery')),
    'on_hold',             (select count(*) from public.orders o where o.status = 'on_hold'),
    'revenue_total',       (select coalesce(sum(case when p.payment_type = 'payment' then p.amount else -p.amount end), 0)
                            from public.payments p where p.status = 'verified'),
    'revenue_in_period',   (select coalesce(sum(case when p.payment_type = 'payment' then p.amount else -p.amount end), 0)
                            from public.payments p
                            where p.status = 'verified'
                              and (p.paid_at at time zone 'Asia/Manila')::date between v_from and v_to),
    'revenue_today',       (select coalesce(sum(case when p.payment_type = 'payment' then p.amount else -p.amount end), 0)
                            from public.payments p
                            where p.status = 'verified'
                              and (p.paid_at at time zone 'Asia/Manila')::date = v_today),
    'outstanding_balance', (select coalesce(sum(f.balance), 0) from public.order_financials f
                            where f.order_status <> 'cancelled'),
    'payments_to_verify',  (select count(*) from public.payments p where p.status = 'pending'),
    'orders_by_status',    (select coalesce(jsonb_object_agg(s.status, s.total), '{}'::jsonb)
                            from (select o.status, count(*) as total from public.orders o group by o.status) s),
    'popular_services',    (select coalesce(jsonb_agg(t order by t.order_count desc), '[]'::jsonb)
                            from (select sv.name, count(*) as order_count
                                  from public.order_services os
                                  join public.services sv on sv.id = os.service_id
                                  join public.orders o on o.id = os.order_id
                                  where o.status <> 'cancelled'
                                  group by sv.name
                                  order by count(*) desc
                                  limit 5) t),
    'staff_workload',      (select coalesce(jsonb_agg(t order by t.active_orders desc, t.full_name), '[]'::jsonb)
                            from (select p.id, p.full_name,
                                         count(distinct a.order_id) filter (
                                           where a.is_active and o.status not in ('released', 'cancelled')) as active_orders
                                  from public.profiles p
                                  left join public.order_assignments a on a.staff_id = p.id
                                  left join public.orders o on o.id = a.order_id
                                  where p.role = 'staff' and p.is_active
                                  group by p.id, p.full_name) t)
  ) into v_result;

  return v_result;
end;
$$;

-- -----------------------------------------------------------------------------
-- 5.6 get_admin_report — numbers for the Reports page (admin only).
--     Dates are Philippine dates, both ends inclusive.
-- -----------------------------------------------------------------------------
create or replace function public.get_admin_report(p_from date, p_to date)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not private.is_admin() then
    raise exception 'Only administrators can view reports.' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from then
    raise exception 'Choose a valid date range.';
  end if;
  if p_to - p_from > 366 then
    raise exception 'Reports are limited to one year at a time.';
  end if;

  with days as (
    select d::date as day from generate_series(p_from, p_to, interval '1 day') d
  ),
  ord as (
    select o.*, (o.created_at at time zone 'Asia/Manila')::date as day
    from public.orders o
    where (o.created_at at time zone 'Asia/Manila')::date between p_from and p_to
  ),
  pay as (
    select p.*, (p.paid_at at time zone 'Asia/Manila')::date as day
    from public.payments p
    where p.status = 'verified'
      and (p.paid_at at time zone 'Asia/Manila')::date between p_from and p_to
  )
  select jsonb_build_object(
    'period', jsonb_build_object('from', p_from, 'to', p_to),
    'totals', jsonb_build_object(
       'orders',      (select count(*) from ord),
       'completed',   (select count(*) from ord where status = 'released'),
       'cancelled',   (select count(*) from ord where status = 'cancelled'),
       'collected',   (select coalesce(sum(amount) filter (where payment_type = 'payment'), 0) from pay),
       'refunded',    (select coalesce(sum(amount) filter (where payment_type = 'refund'), 0) from pay),
       'outstanding', (select coalesce(sum(f.balance), 0) from public.order_financials f
                       join ord on ord.id = f.order_id where ord.status <> 'cancelled')
    ),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object(
                 'day', d.day,
                 'orders',    (select count(*) from ord where ord.day = d.day),
                 'completed', (select count(*) from public.orders o
                               where o.status = 'released'
                                 and (o.released_at at time zone 'Asia/Manila')::date = d.day),
                 'cancelled', (select count(*) from ord where ord.day = d.day and ord.status = 'cancelled'),
                 'revenue',   (select coalesce(sum(case when pay.payment_type = 'payment' then pay.amount else -pay.amount end), 0)
                               from pay where pay.day = d.day)
               ) order by d.day), '[]'::jsonb) from days d),
    'status_distribution', (select coalesce(jsonb_object_agg(t.status, t.n), '{}'::jsonb)
                            from (select status, count(*) as n from ord group by status) t),
    'services', (select coalesce(jsonb_agg(t order by t.order_count desc, t.name), '[]'::jsonb)
                 from (select sv.name, sv.pricing_unit,
                              count(*) as order_count,
                              coalesce(sum(coalesce(os.confirmed_quantity, os.estimated_quantity)), 0) as quantity,
                              coalesce(sum(os.line_total), 0) as sales
                       from public.order_services os
                       join ord on ord.id = os.order_id and ord.status <> 'cancelled'
                       join public.services sv on sv.id = os.service_id
                       group by sv.name, sv.pricing_unit) t),
    'staff', (select coalesce(jsonb_agg(t order by t.full_name), '[]'::jsonb)
              from (select p.full_name,
                           (select count(distinct a.order_id) from public.order_assignments a
                             join public.orders o on o.id = a.order_id
                             where a.staff_id = p.id and a.is_active
                               and o.status not in ('released', 'cancelled')) as active_orders,
                           (select count(*) from public.order_processing_updates u
                             where u.recorded_by = p.id
                               and (u.created_at at time zone 'Asia/Manila')::date between p_from and p_to) as processing_steps,
                           (select count(*) from public.quality_checks q
                             where q.checked_by = p.id
                               and (q.created_at at time zone 'Asia/Manila')::date between p_from and p_to) as quality_checks,
                           (select count(*) from public.laundry_intakes i
                             where i.received_by = p.id
                               and (i.received_at at time zone 'Asia/Manila')::date between p_from and p_to) as bags_received,
                           (select count(distinct a.order_id) from public.order_assignments a
                             join public.orders o on o.id = a.order_id
                             where a.staff_id = p.id and o.status = 'released'
                               and (o.released_at at time zone 'Asia/Manila')::date between p_from and p_to) as orders_completed
                    from public.profiles p
                    where p.role = 'staff') t),
    'cancelled', (select coalesce(jsonb_agg(jsonb_build_object(
                    'reference_no', ord.reference_no, 'customer', p.full_name,
                    'reason', ord.cancel_reason, 'created_at', ord.created_at) order by ord.created_at desc), '[]'::jsonb)
                  from ord join public.profiles p on p.id = ord.customer_id
                  where ord.status = 'cancelled'),
    'outstanding', (select coalesce(jsonb_agg(jsonb_build_object(
                      'order_id', f.order_id, 'reference_no', f.reference_no, 'customer', p.full_name,
                      'status', f.order_status, 'total_due', f.total_due, 'balance', f.balance)
                      order by f.balance desc), '[]'::jsonb)
                    from public.order_financials f
                    join ord on ord.id = f.order_id
                    join public.profiles p on p.id = f.customer_id
                    where f.balance > 0 and f.order_status <> 'cancelled')
  ) into v_result;

  return v_result;
end;
$$;


-- =============================================================================
-- 6. ROW LEVEL SECURITY FOR THE NEW TABLES
-- =============================================================================
alter table public.shop_settings            enable row level security;
alter table public.order_processing_updates enable row level security;
alter table public.quality_checks           enable row level security;
alter table public.laundry_intake_revisions enable row level security;

-- shop_settings: everyone (even visitors) reads; only admins change.
create policy "shop_settings: everyone reads"
  on public.shop_settings for select to anon, authenticated
  using (true);

create policy "shop_settings: admins update"
  on public.shop_settings for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
-- No INSERT / DELETE policies: the single row is created by this script.

-- order_processing_updates: readable with the order (customer sees progress);
-- written by assigned staff or admin; never edited or deleted.
create policy "processing_updates: read with the order"
  on public.order_processing_updates for select to authenticated
  using (private.can_access_order(order_id));

create policy "processing_updates: assigned staff or admin record"
  on public.order_processing_updates for insert to authenticated
  with check (private.is_assigned_to_order(order_id) or (select private.is_admin()));

-- quality_checks: internal record (staff/admin only); never edited or deleted.
create policy "quality_checks: assigned staff or admin read"
  on public.quality_checks for select to authenticated
  using (private.is_assigned_to_order(order_id) or (select private.is_admin()));

create policy "quality_checks: assigned staff or admin record"
  on public.quality_checks for insert to authenticated
  with check (private.is_assigned_to_order(order_id) or (select private.is_admin()));

-- laundry_intake_revisions: written only by trigger; read by admin / assigned staff.
create policy "intake_revisions: assigned staff or admin read"
  on public.laundry_intake_revisions for select to authenticated
  using (private.is_assigned_to_order(order_id) or (select private.is_admin()));


-- =============================================================================
-- 7. PRIVILEGES
-- =============================================================================
revoke all on public.shop_settings, public.order_processing_updates,
              public.quality_checks, public.laundry_intake_revisions from anon;
grant select on public.shop_settings to anon;

revoke insert, delete, truncate on public.shop_settings from authenticated;
revoke update, delete, truncate on public.order_processing_updates from authenticated;
revoke update, delete, truncate on public.quality_checks from authenticated;
revoke insert, update, delete, truncate on public.laundry_intake_revisions from authenticated;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

revoke all on function public.place_order(uuid, jsonb, text, text, timestamptz, text, uuid,
                                          text, text, text, integer, text, text) from public, anon;
grant execute on function public.place_order(uuid, jsonb, text, text, timestamptz, text, uuid,
                                             text, text, text, integer, text, text) to authenticated;
revoke all on function public.complete_quality_check(uuid, boolean, boolean, boolean, boolean, boolean, boolean, text, boolean) from public, anon;
grant execute on function public.complete_quality_check(uuid, boolean, boolean, boolean, boolean, boolean, boolean, text, boolean) to authenticated;
revoke all on function public.get_schedule_slots(date) from public, anon;
grant execute on function public.get_schedule_slots(date) to authenticated;
revoke all on function public.get_admin_report(date, date) from public, anon;
grant execute on function public.get_admin_report(date, date) to authenticated;
revoke all on function public.get_admin_dashboard_summary(date, date) from public, anon;
grant execute on function public.get_admin_dashboard_summary(date, date) to authenticated;

-- The re-created view needs its grants again.
revoke all on public.order_financials from anon;
grant select on public.order_financials to authenticated;

-- =============================================================================
-- END OF PART 2 SCHEMA
-- =============================================================================

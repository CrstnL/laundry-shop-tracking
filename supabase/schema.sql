-- =============================================================================
--  LAUNDRY SHOP ORDER AND TRACKING SYSTEM — Supabase / PostgreSQL schema
-- =============================================================================
--  Run this whole file once in the Supabase SQL Editor on a NEW project.
--
--  Sections
--    1. Tables, keys, constraints and indexes
--    2. Helper functions (role checks used by RLS)
--    3. Triggers and business-rule functions
--    4. Application functions (RPC) and reporting views
--    5. Row Level Security (RLS) policies
--    6. Privileges
--
--  Conventions
--    * Money:   NUMERIC(10,2)   (never FLOAT: no rounding errors)
--    * Weight:  NUMERIC(8,2)    (kilograms)
--    * Time:    TIMESTAMPTZ     (stored in UTC, shown in Asia/Manila)
--    * Status values are TEXT with CHECK constraints (easy to read in a
--      defense and easy to extend later), not PostgreSQL ENUM types.
-- =============================================================================


-- =============================================================================
-- 1. TABLES
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1.1 profiles — one row per user account (1:1 with auth.users)
-- -----------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text        not null check (char_length(trim(full_name)) between 2 and 120),
  email       text        not null unique,
  phone       text        check (phone is null or phone ~ '^[0-9+() -]{7,20}$'),
  address     text        check (address is null or char_length(address) <= 300),
  role        text        not null default 'customer'
                          check (role in ('customer', 'staff', 'admin')),
  is_active   boolean     not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table  public.profiles      is 'Application profile for every Supabase Auth user. Holds the role used for authorization.';
comment on column public.profiles.role is 'customer (default for public sign-up) | staff | admin. Only an admin can change it.';

-- -----------------------------------------------------------------------------
-- 1.2 services — laundry services and add-ons with CURRENT prices
-- -----------------------------------------------------------------------------
create table public.services (
  id                uuid primary key default gen_random_uuid(),
  name              text          not null unique check (char_length(trim(name)) between 2 and 80),
  description       text          check (description is null or char_length(description) <= 500),
  category          text          not null default 'main' check (category in ('main', 'add_on')),
  pricing_unit      text          not null
                                  check (pricing_unit in ('per_kg', 'per_piece', 'per_load', 'flat', 'quotation')),
  rate              numeric(10,2) check (rate is null or rate >= 0),
  minimum_charge    numeric(10,2) not null default 0 check (minimum_charge >= 0),
  turnaround_hours  integer       not null default 24 check (turnaround_hours between 1 and 720),
  is_active         boolean       not null default true,
  created_at        timestamptz   not null default now(),
  updated_at        timestamptz   not null default now(),
  -- Every priced service needs a rate; only quotation services may leave it empty.
  constraint services_rate_required check (pricing_unit = 'quotation' or rate is not null)
);

comment on column public.services.pricing_unit is 'per_kg, per_piece, per_load, flat (one fee per order, e.g. express), quotation (price set by admin after inspection)';

-- -----------------------------------------------------------------------------
-- 1.3 orders — order header (one per customer request)
-- -----------------------------------------------------------------------------
create sequence public.order_reference_seq start 1;

create table public.orders (
  id                    uuid primary key default gen_random_uuid(),
  reference_no          text          not null unique,
  customer_id           uuid          not null references public.profiles (id) on delete restrict,
  -- Random id created by the browser for each "Submit order" click.
  -- UNIQUE (customer_id, client_request_id) stops double-click duplicates.
  client_request_id     uuid          not null default gen_random_uuid(),
  release_method        text          not null default 'pickup' check (release_method in ('pickup', 'delivery')),
  delivery_address      text          check (delivery_address is null or char_length(delivery_address) <= 300),
  preferred_schedule    timestamptz,
  special_instructions  text          check (special_instructions is null or char_length(special_instructions) <= 1000),
  status                text          not null default 'submitted'
                                      check (status in ('submitted', 'accepted', 'received', 'inspected',
                                                        'processing', 'quality_check', 'ready_for_pickup',
                                                        'out_for_delivery', 'released', 'cancelled', 'on_hold')),
  discount_amount       numeric(10,2) not null default 0 check (discount_amount >= 0),
  cancel_reason         text,
  hold_reason           text,
  estimated_completion  timestamptz,
  created_by            uuid          references public.profiles (id) on delete set null,
  released_at           timestamptz,
  created_at            timestamptz   not null default now(),
  updated_at            timestamptz   not null default now(),

  constraint orders_client_request_unique unique (customer_id, client_request_id),
  constraint orders_delivery_needs_address
    check (release_method <> 'delivery' or delivery_address is not null),
  constraint orders_cancel_needs_reason
    check (status <> 'cancelled' or char_length(trim(coalesce(cancel_reason, ''))) > 0),
  constraint orders_hold_needs_reason
    check (status <> 'on_hold' or char_length(trim(coalesce(hold_reason, ''))) > 0),
  constraint orders_released_needs_timestamp
    check (status <> 'released' or released_at is not null)
);

comment on column public.orders.reference_no is 'Human-friendly unique reference, e.g. LND-261210-00001. Generated by trigger.';

-- -----------------------------------------------------------------------------
-- 1.4 order_services — JUNCTION TABLE (orders M:N services)
-- -----------------------------------------------------------------------------
create table public.order_services (
  id                      uuid primary key default gen_random_uuid(),
  order_id                uuid          not null references public.orders (id) on delete cascade,
  service_id              uuid          not null references public.services (id) on delete restrict,
  -- Snapshot of the price at ordering time (copied by trigger) so later
  -- price changes never alter historical orders.
  pricing_unit            text          not null
                                        check (pricing_unit in ('per_kg', 'per_piece', 'per_load', 'flat', 'quotation')),
  applied_rate            numeric(10,2) check (applied_rate is null or applied_rate >= 0),
  applied_minimum_charge  numeric(10,2) not null default 0 check (applied_minimum_charge >= 0),
  -- Customer's estimate vs. quantity confirmed by staff after weighing/counting.
  estimated_quantity      numeric(8,2)  check (estimated_quantity is null or estimated_quantity > 0),
  confirmed_quantity      numeric(8,2)  check (confirmed_quantity is null or confirmed_quantity > 0),
  -- Computed by PostgreSQL from the columns above; cannot be written directly.
  -- Uses confirmed quantity when available, otherwise the estimate.
  -- 'flat' items are charged once; quotation items stay NULL until priced.
  line_total              numeric(10,2) generated always as (
                            case
                              when applied_rate is null then null
                              when pricing_unit in ('flat', 'quotation') then
                                greatest(applied_rate, applied_minimum_charge)
                              else
                                greatest(round(applied_rate * coalesce(confirmed_quantity, estimated_quantity, 0), 2),
                                         applied_minimum_charge)
                            end
                          ) stored,
  notes                   text          check (notes is null or char_length(notes) <= 500),
  created_at              timestamptz   not null default now(),

  constraint order_services_unique_service unique (order_id, service_id)
);

comment on table public.order_services is 'Associative entity resolving the many-to-many relationship between orders and services.';

-- -----------------------------------------------------------------------------
-- 1.5 laundry_intakes — one row per bag physically received
-- -----------------------------------------------------------------------------
create table public.laundry_intakes (
  id                uuid primary key default gen_random_uuid(),
  order_id          uuid         not null references public.orders (id) on delete cascade,
  bag_label         text         not null check (char_length(trim(bag_label)) between 1 and 40),
  weight_kg         numeric(8,2) not null check (weight_kg > 0 and weight_kg <= 500),
  item_count        integer      not null default 0 check (item_count >= 0),
  inspection_notes  text         check (inspection_notes is null or char_length(inspection_notes) <= 1000),
  received_by       uuid         not null references public.profiles (id) on delete restrict,
  received_at       timestamptz  not null default now(),

  constraint laundry_intakes_unique_bag unique (order_id, bag_label)
);

-- -----------------------------------------------------------------------------
-- 1.6 order_status_logs — permanent audit trail of status changes
-- -----------------------------------------------------------------------------
create table public.order_status_logs (
  id           bigint generated always as identity primary key,
  order_id     uuid        not null references public.orders (id) on delete cascade,
  from_status  text,                                   -- NULL for the first log (order created)
  to_status    text        not null,
  changed_by   uuid        references public.profiles (id) on delete set null,
  remarks      text        check (remarks is null or char_length(remarks) <= 500),
  created_at   timestamptz not null default now(),

  constraint order_status_logs_changed check (from_status is distinct from to_status)
);

-- -----------------------------------------------------------------------------
-- 1.7 payments — payments and refunds (separate from order status)
-- -----------------------------------------------------------------------------
create table public.payments (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid          not null references public.orders (id) on delete restrict,
  payment_type  text          not null default 'payment' check (payment_type in ('payment', 'refund')),
  amount        numeric(10,2) not null check (amount > 0),
  method        text          not null check (method in ('cash', 'gcash', 'maya', 'bank_transfer', 'card')),
  reference_no  text          check (reference_no is null or char_length(reference_no) <= 100),
  status        text          not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  notes         text          check (notes is null or char_length(notes) <= 500),
  recorded_by   uuid          references public.profiles (id) on delete set null,
  verified_by   uuid          references public.profiles (id) on delete set null,
  verified_at   timestamptz,
  paid_at       timestamptz   not null default now(),
  created_at    timestamptz   not null default now(),

  -- Online payments must carry the transaction reference for verification.
  constraint payments_online_needs_reference
    check (method = 'cash' or payment_type = 'refund' or reference_no is not null),
  -- A verified payment must say who verified it and when.
  constraint payments_verified_fields
    check (status <> 'verified' or (verified_by is not null and verified_at is not null))
);

-- One transaction reference can only be used once per payment method.
create unique index payments_unique_reference
  on public.payments (method, reference_no)
  where reference_no is not null and payment_type = 'payment';

-- -----------------------------------------------------------------------------
-- 1.8 order_assignments — JUNCTION TABLE (orders M:N staff profiles)
-- -----------------------------------------------------------------------------
create table public.order_assignments (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid        not null references public.orders (id) on delete cascade,
  staff_id     uuid        not null references public.profiles (id) on delete restrict,
  task         text        not null default 'processing'
                           check (task in ('intake', 'processing', 'quality_check', 'release')),
  assigned_by  uuid        references public.profiles (id) on delete set null,
  is_active    boolean     not null default true,
  notes        text        check (notes is null or char_length(notes) <= 300),
  assigned_at  timestamptz not null default now(),

  constraint order_assignments_unique unique (order_id, staff_id, task)
);

-- -----------------------------------------------------------------------------
-- 1.9 notifications — in-app notifications
-- -----------------------------------------------------------------------------
create table public.notifications (
  id            uuid primary key default gen_random_uuid(),
  recipient_id  uuid        not null references public.profiles (id) on delete cascade,
  order_id      uuid        references public.orders (id) on delete cascade,
  title         text        not null check (char_length(title) <= 120),
  message       text        not null check (char_length(message) <= 500),
  is_read       boolean     not null default false,
  created_at    timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 1.10 operating_hours — shop schedule per weekday
-- -----------------------------------------------------------------------------
create table public.operating_hours (
  day_of_week  smallint primary key check (day_of_week between 0 and 6),  -- 0 = Sunday
  opens_at     time,
  closes_at    time,
  is_closed    boolean     not null default false,
  updated_at   timestamptz not null default now(),

  constraint operating_hours_valid
    check (is_closed or (opens_at is not null and closes_at is not null and closes_at > opens_at))
);

-- -----------------------------------------------------------------------------
-- 1.11 Indexes on foreign keys and common filters
--      (PostgreSQL does NOT index foreign keys automatically.)
-- -----------------------------------------------------------------------------
create index profiles_role_idx              on public.profiles (role);
create index orders_customer_idx            on public.orders (customer_id);
create index orders_status_idx              on public.orders (status);
create index orders_created_at_idx          on public.orders (created_at desc);
create index orders_created_by_idx          on public.orders (created_by);
create index order_services_service_idx     on public.order_services (service_id);
create index laundry_intakes_received_by_idx on public.laundry_intakes (received_by);
create index order_status_logs_order_idx    on public.order_status_logs (order_id, created_at);
create index order_status_logs_changed_by_idx on public.order_status_logs (changed_by);
create index payments_order_idx             on public.payments (order_id);
create index payments_paid_at_idx           on public.payments (paid_at);
create index payments_recorded_by_idx       on public.payments (recorded_by);
create index payments_verified_by_idx       on public.payments (verified_by);
create index order_assignments_staff_idx    on public.order_assignments (staff_id) where is_active;
create index order_assignments_assigned_by_idx on public.order_assignments (assigned_by);
create index notifications_recipient_idx    on public.notifications (recipient_id, is_read, created_at desc);
create index notifications_order_idx        on public.notifications (order_id);


-- =============================================================================
-- 2. HELPER FUNCTIONS (used by RLS policies and triggers)
-- =============================================================================
-- They live in a separate "private" schema. Supabase only exposes the "public"
-- schema through its REST API, so these cannot be called directly as RPCs.
--
-- SECURITY DEFINER  = runs with the privileges of the function owner, so it can
--                     read public.profiles WITHOUT applying the profiles RLS
--                     policy again. This is what prevents "infinite recursion
--                     detected in policy" errors.
-- set search_path = '' = every object is schema-qualified, so nobody can
--                     hijack the function by creating a look-alike table.
-- =============================================================================

create schema if not exists private;

-- Is this statement coming from a trusted backend context (SQL Editor,
-- migrations, Supabase Auth itself, or the service-role key) rather than a
-- logged-in/anonymous website user?  Website requests always carry a JWT with
-- role "anon" or "authenticated".
create or replace function private.is_trusted_backend()
returns boolean
language sql
stable
set search_path = ''
as $$
  select auth.uid() is null
     and coalesce(auth.jwt() ->> 'role', 'service_role') not in ('anon', 'authenticated');
$$;

-- Role of the logged-in user, or NULL if not logged in / deactivated.
create or replace function private.current_app_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid()
    and p.is_active;
$$;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.current_app_role() = 'admin', false);
$$;

create or replace function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.current_app_role() = 'staff', false);
$$;

-- Does the logged-in user own (as customer) this order?
create or replace function private.is_order_owner(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.orders o
    where o.id = p_order_id and o.customer_id = auth.uid()
  );
$$;

-- Is the logged-in user an ACTIVE staff member with an ACTIVE assignment on this order?
create or replace function private.is_assigned_to_order(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_staff() and exists (
    select 1 from public.order_assignments a
    where a.order_id = p_order_id
      and a.staff_id = auth.uid()
      and a.is_active
  );
$$;

-- Can the logged-in user see this order at all?
-- customer → own orders; staff → assigned orders or walk-ins they created; admin → all.
create or replace function private.can_access_order(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin()
      or private.is_assigned_to_order(p_order_id)
      or exists (
           select 1 from public.orders o
           where o.id = p_order_id
             and (o.customer_id = auth.uid()
                  or (o.created_by = auth.uid() and private.is_staff()))
         );
$$;

-- Can the logged-in user still edit the service lines of this order as a draft?
-- (Only while it is "submitted", by the customer or the staff member who encoded it.)
create or replace function private.can_edit_draft_order(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.orders o
    where o.id = p_order_id
      and o.status = 'submitted'
      and (o.customer_id = auth.uid() or o.created_by = auth.uid())
  );
$$;

-- Staff may read the profile of customers whose orders are assigned to them.
create or replace function private.staff_can_view_profile(p_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_staff() and exists (
    select 1
    from public.orders o
    join public.order_assignments a on a.order_id = o.id
    where o.customer_id = p_profile_id
      and a.staff_id = auth.uid()
      and a.is_active
  );
$$;

-- Total amount due for an order = sum of priced lines − discount (never below 0).
create or replace function private.order_amount_due(p_order_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
           coalesce((select sum(os.line_total) from public.order_services os where os.order_id = p_order_id), 0)
           - coalesce((select o.discount_amount from public.orders o where o.id = p_order_id), 0),
           0)::numeric(10,2);
$$;

-- Verified payments minus verified refunds.
create or replace function private.order_net_paid(p_order_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(case when p.payment_type = 'payment' then p.amount else -p.amount end), 0)::numeric(10,2)
  from public.payments p
  where p.order_id = p_order_id
    and p.status = 'verified';
$$;

-- Workflow rule: which status changes are allowed?
create or replace function private.is_valid_status_transition(p_from text, p_to text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case p_from
    when 'submitted'        then p_to in ('accepted', 'cancelled')
    when 'accepted'         then p_to in ('received', 'on_hold', 'cancelled')
    when 'received'         then p_to in ('inspected', 'on_hold', 'cancelled')
    when 'inspected'        then p_to in ('processing', 'on_hold', 'cancelled')
    when 'processing'       then p_to in ('quality_check', 'on_hold')
    when 'quality_check'    then p_to in ('ready_for_pickup', 'processing', 'on_hold')
    when 'ready_for_pickup' then p_to in ('released', 'out_for_delivery', 'on_hold')
    when 'out_for_delivery' then p_to in ('released', 'ready_for_pickup')
    when 'on_hold'          then p_to not in ('submitted', 'on_hold', 'released')  -- resume target checked in trigger
    else false                                                                      -- released / cancelled are final
  end;
$$;


-- =============================================================================
-- 3. TRIGGERS AND BUSINESS RULES
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 3.1 Create a profile automatically when someone signs up (Supabase Auth)
--     The role is ALWAYS 'customer'. Anything the browser puts in the sign-up
--     metadata (e.g. {"role":"admin"}) is ignored on purpose.
-- -----------------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name  text := trim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  v_phone text := trim(coalesce(new.raw_user_meta_data ->> 'phone', ''));
begin
  if char_length(v_name) < 2 then
    v_name := split_part(coalesce(new.email, 'New Customer'), '@', 1);
    if char_length(v_name) < 2 then v_name := 'New Customer'; end if;
  end if;

  insert into public.profiles (id, full_name, email, phone, role)
  values (
    new.id,
    left(v_name, 120),
    coalesce(new.email, new.id::text || '@no-email.local'),
    case when v_phone ~ '^[0-9+() -]{7,20}$' then v_phone end,
    'customer'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Keep profiles.email in sync when a user changes their login email.
create or replace function private.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email and new.email is not null)
  execute function private.handle_user_email_change();

-- -----------------------------------------------------------------------------
-- 3.2 Generic "updated_at = now()" trigger
-- -----------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger services_set_updated_at
  before update on public.services
  for each row execute function private.set_updated_at();

create trigger operating_hours_set_updated_at
  before update on public.operating_hours
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3.3 Protect privileged profile columns (prevents privilege escalation)
-- -----------------------------------------------------------------------------
create or replace function private.profiles_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();

  if private.is_trusted_backend() then
    return new;                                   -- SQL Editor / service role
  end if;

  if new.id <> old.id then
    raise exception 'Profile id cannot be changed.';
  end if;

  if new.email is distinct from old.email then
    raise exception 'Email is managed by authentication and cannot be edited here.';
  end if;

  if new.role is distinct from old.role or new.is_active is distinct from old.is_active then
    if not private.is_admin() then
      raise exception 'Only an administrator can change roles or account status.'
        using errcode = '42501';                  -- insufficient_privilege
    end if;
    if old.id = auth.uid() then
      raise exception 'Administrators cannot change their own role or deactivate themselves.'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

create trigger profiles_before_update
  before update on public.profiles
  for each row execute function private.profiles_before_update();

-- -----------------------------------------------------------------------------
-- 3.4 Orders: reference number and safe defaults on INSERT
--     Reference format: LND-YYMMDD-00001 (date in Philippine time).
--     The sequence never repeats a number, and reference_no is UNIQUE.
-- -----------------------------------------------------------------------------
create or replace function private.orders_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_role text;
begin
  new.reference_no := 'LND-'
                      || to_char(now() at time zone 'Asia/Manila', 'YYMMDD') || '-'
                      || lpad(nextval('public.order_reference_seq')::text, 5, '0');
  new.created_at := now();
  new.updated_at := now();

  if private.is_trusted_backend() then
    return new;
  end if;

  v_role := private.current_app_role();
  new.created_by   := auth.uid();
  new.status       := 'submitted';                -- every order starts here
  new.released_at  := null;
  new.cancel_reason := null;
  new.hold_reason  := null;

  if v_role = 'customer' then
    if new.customer_id <> auth.uid() then
      raise exception 'Customers can only create orders for themselves.' using errcode = '42501';
    end if;
    new.discount_amount := 0;                     -- customers cannot give themselves discounts
    new.estimated_completion := null;
  elsif v_role in ('staff', 'admin') then
    -- Walk-in order encoded by the shop: the owner of the order must be a customer account.
    if not exists (select 1 from public.profiles p
                   where p.id = new.customer_id and p.role = 'customer' and p.is_active) then
      raise exception 'Walk-in orders must belong to an active customer account.';
    end if;
    if v_role = 'staff' then
      new.discount_amount := 0;
    end if;
  else
    raise exception 'Your account is not allowed to create orders.' using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger orders_before_insert
  before insert on public.orders
  for each row execute function private.orders_before_insert();

-- -----------------------------------------------------------------------------
-- 3.5 Orders: workflow + column permissions on UPDATE
-- -----------------------------------------------------------------------------
create or replace function private.orders_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_role        text := private.current_app_role();
  v_trusted     boolean := private.is_trusted_backend();
  v_prev_status text;
begin
  -- (a) Columns nobody may change after creation.
  if new.id <> old.id
     or new.reference_no <> old.reference_no
     or new.customer_id <> old.customer_id
     or new.client_request_id <> old.client_request_id
     or new.created_by is distinct from old.created_by
     or new.created_at <> old.created_at then
    raise exception 'Order identity fields cannot be changed.';
  end if;

  -- (b) Finished orders are read-only (history must be preserved).
  if old.status in ('released', 'cancelled') and not v_trusted then
    raise exception 'Order % is % and can no longer be modified.', old.reference_no, old.status;
  end if;

  -- (c) What each role is allowed to change.
  if not v_trusted then
    if v_role = 'customer' then
      if old.status <> 'submitted' then
        raise exception 'You can only edit or cancel an order while it is still submitted.' using errcode = '42501';
      end if;
      if new.status not in ('submitted', 'cancelled')
         or new.discount_amount <> old.discount_amount
         or new.hold_reason is distinct from old.hold_reason
         or new.estimated_completion is distinct from old.estimated_completion
         or new.released_at is distinct from old.released_at then
        raise exception 'Customers can only edit order details or cancel a submitted order.' using errcode = '42501';
      end if;

    elsif v_role = 'staff' then
      if new.discount_amount <> old.discount_amount
         or new.release_method <> old.release_method
         or new.delivery_address is distinct from old.delivery_address
         or new.preferred_schedule is distinct from old.preferred_schedule
         or new.special_instructions is distinct from old.special_instructions
         or new.cancel_reason is distinct from old.cancel_reason then
        raise exception 'Staff can only update the status, hold reason and estimated completion.' using errcode = '42501';
      end if;
      if new.status in ('accepted', 'cancelled') and new.status <> old.status then
        raise exception 'Only an administrator can accept or cancel orders.' using errcode = '42501';
      end if;

    elsif v_role <> 'admin' or v_role is null then
      raise exception 'Not allowed.' using errcode = '42501';
    end if;
  end if;

  -- (d) Status workflow.
  if new.status <> old.status then
    if not private.is_valid_status_transition(old.status, new.status) then
      raise exception 'Invalid status change: % → %.', old.status, new.status;
    end if;

    -- Resuming from on_hold must return to the stage where the order was paused.
    if old.status = 'on_hold' and new.status <> 'cancelled' then
      select l.from_status into v_prev_status
      from public.order_status_logs l
      where l.order_id = old.id and l.to_status = 'on_hold'
      order by l.created_at desc, l.id desc
      limit 1;
      if v_prev_status is distinct from new.status then
        raise exception 'This order was put on hold during "%"; it must resume to that stage.', v_prev_status;
      end if;
      new.hold_reason := null;
    end if;

    -- Cannot be "inspected" until the bags are recorded and every line has a
    -- confirmed quantity (or a quoted price) → the final charge is known.
    if new.status = 'inspected' then
      if not exists (select 1 from public.laundry_intakes i where i.order_id = new.id) then
        raise exception 'Record at least one laundry intake (bag weight) before marking as inspected.';
      end if;
      if exists (select 1 from public.order_services os
                 where os.order_id = new.id
                   and (os.applied_rate is null
                        or (os.pricing_unit in ('per_kg', 'per_piece', 'per_load')
                            and os.confirmed_quantity is null))) then
        raise exception 'Confirm the quantity (or set the quoted price) of every service before marking as inspected.';
      end if;
    end if;

    if new.status = 'out_for_delivery' and new.release_method <> 'delivery' then
      raise exception 'Only delivery orders can be sent out for delivery.';
    end if;

    -- Laundry is released only when fully paid.
    if new.status = 'released' then
      if private.order_net_paid(new.id) < private.order_amount_due(new.id) then
        raise exception 'Order % still has an unpaid balance of %.',
          new.reference_no, private.order_amount_due(new.id) - private.order_net_paid(new.id);
      end if;
      new.released_at := now();
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create trigger orders_before_update
  before update on public.orders
  for each row execute function private.orders_before_update();

-- -----------------------------------------------------------------------------
-- 3.6 Orders: write the status history + notify the customer
--     SECURITY DEFINER because nobody has INSERT rights on the log tables;
--     only this trigger can write them, so the history cannot be faked.
--     Optional remarks are passed by public.update_order_status() through a
--     transaction-local setting.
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
begin
  if tg_op = 'INSERT' then
    insert into public.order_status_logs (order_id, from_status, to_status, changed_by, remarks)
    values (new.id, null, new.status, auth.uid(), coalesce(v_remarks, 'Order submitted'));

    insert into public.notifications (recipient_id, order_id, title, message)
    values (new.customer_id, new.id, 'Order received',
            'We received your order ' || new.reference_no || '. We will review it shortly.');
    return new;
  end if;

  if new.status is distinct from old.status then
    insert into public.order_status_logs (order_id, from_status, to_status, changed_by, remarks)
    values (new.id, old.status, new.status, auth.uid(),
            coalesce(v_remarks,
                     case new.status when 'cancelled' then new.cancel_reason
                                     when 'on_hold'  then new.hold_reason end));

    -- Notify only on milestones the customer cares about.
    v_title := case new.status
      when 'accepted'         then 'Order accepted'
      when 'inspected'        then 'Final weight recorded'
      when 'ready_for_pickup' then 'Ready for pickup'
      when 'out_for_delivery' then 'Out for delivery'
      when 'released'         then 'Order completed'
      when 'cancelled'        then 'Order cancelled'
      when 'on_hold'          then 'Order on hold'
    end;

    if v_title is not null then
      v_message := case new.status
        when 'accepted'         then 'Your order ' || new.reference_no || ' was accepted by the shop.'
        when 'inspected'        then 'Your laundry for ' || new.reference_no || ' was weighed and inspected. Your final charge is now available.'
        when 'ready_for_pickup' then 'Your laundry for ' || new.reference_no || ' is clean and ready.'
        when 'out_for_delivery' then 'Your laundry for ' || new.reference_no || ' is on its way.'
        when 'released'         then 'Order ' || new.reference_no || ' has been released. Thank you!'
        when 'cancelled'        then 'Order ' || new.reference_no || ' was cancelled. Reason: ' || coalesce(new.cancel_reason, '-')
        when 'on_hold'          then 'Order ' || new.reference_no || ' is on hold. Reason: ' || coalesce(new.hold_reason, '-')
      end;
      insert into public.notifications (recipient_id, order_id, title, message)
      values (new.customer_id, new.id, v_title, left(v_message, 500));
    end if;
  end if;

  return new;
end;
$$;

create trigger orders_after_write
  after insert or update of status on public.orders
  for each row execute function private.orders_after_write();

-- -----------------------------------------------------------------------------
-- 3.7 Order lines: copy the CURRENT price into the line (price snapshot) and
--     control who may change quantities and prices.
-- -----------------------------------------------------------------------------
create or replace function private.order_services_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_role    text := private.current_app_role();
  v_trusted boolean := private.is_trusted_backend();
  v_status  text;
  v_service public.services%rowtype;
begin
  select o.status into v_status from public.orders o where o.id = new.order_id;

  if tg_op = 'INSERT' then
    select * into v_service from public.services s where s.id = new.service_id;
    if not found then
      raise exception 'Service not found or currently unavailable.';
    end if;
    if not v_service.is_active and not v_trusted then
      raise exception 'The service "%" is currently unavailable.', v_service.name;
    end if;

    -- Price snapshot: always taken from the services table, never from the browser.
    new.pricing_unit           := v_service.pricing_unit;
    new.applied_rate           := v_service.rate;
    new.applied_minimum_charge := v_service.minimum_charge;
    new.created_at             := now();

    if not v_trusted then
      if v_role = 'admin' then
        if v_status not in ('submitted', 'accepted', 'received', 'inspected') then
          raise exception 'Services can no longer be added to an order in status %.', v_status;
        end if;
      elsif v_status <> 'submitted' then
        raise exception 'Services can only be added while the order is submitted.';
      else
        new.confirmed_quantity := null;           -- only staff/admin confirm quantities
      end if;
    end if;

    if new.pricing_unit in ('per_kg', 'per_piece', 'per_load') and new.estimated_quantity is null then
      raise exception 'Please enter an estimated quantity for "%".', v_service.name;
    end if;
    return new;
  end if;

  -- UPDATE
  if new.order_id <> old.order_id or new.service_id <> old.service_id
     or new.pricing_unit <> old.pricing_unit or new.created_at <> old.created_at then
    raise exception 'Order line identity cannot be changed; remove the line and add a new one.';
  end if;

  if v_trusted then
    return new;
  end if;

  if v_status in ('ready_for_pickup', 'out_for_delivery', 'released', 'cancelled') then
    raise exception 'Charges are locked once an order is %.', v_status;
  end if;

  if v_role = 'admin' then
    return new;                                   -- may set quotes / override price
  elsif v_role = 'staff' then
    if new.applied_rate is distinct from old.applied_rate
       or new.applied_minimum_charge <> old.applied_minimum_charge
       or new.estimated_quantity is distinct from old.estimated_quantity then
      raise exception 'Staff can only record the confirmed quantity.' using errcode = '42501';
    end if;
  else  -- customer (RLS already limits this to their own submitted order)
    if new.applied_rate is distinct from old.applied_rate
       or new.applied_minimum_charge <> old.applied_minimum_charge
       or new.confirmed_quantity is distinct from old.confirmed_quantity then
      raise exception 'Customers can only change the estimated quantity and notes.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger order_services_before_write
  before insert or update on public.order_services
  for each row execute function private.order_services_before_write();

-- -----------------------------------------------------------------------------
-- 3.8 Laundry intake: stamp who received it; only while order is being received
-- -----------------------------------------------------------------------------
create or replace function private.laundry_intakes_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_status text;
begin
  if tg_op = 'UPDATE' and new.order_id <> old.order_id then
    raise exception 'An intake record cannot be moved to another order.';
  end if;

  if private.is_trusted_backend() then
    return new;
  end if;

  select o.status into v_status from public.orders o where o.id = new.order_id;
  if v_status not in ('accepted', 'received', 'inspected') then
    raise exception 'Intake can only be recorded for accepted/received orders (current status: %).', v_status;
  end if;

  if tg_op = 'INSERT' then
    new.received_by := auth.uid();                -- cannot be faked by the browser
    new.received_at := now();
  else
    new.received_by := old.received_by;
    new.received_at := old.received_at;
  end if;
  return new;
end;
$$;

create trigger laundry_intakes_before_write
  before insert or update on public.laundry_intakes
  for each row execute function private.laundry_intakes_before_write();

-- -----------------------------------------------------------------------------
-- 3.9 Payments: who may record what, and no over-payment / over-refund
-- -----------------------------------------------------------------------------
create or replace function private.payments_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_role     text := private.current_app_role();
  v_trusted  boolean := private.is_trusted_backend();
  v_status   text;
  v_due      numeric;
  v_paid     numeric;
begin
  select o.status into v_status from public.orders o where o.id = new.order_id;

  if tg_op = 'INSERT' then
    new.created_at := now();
    if not v_trusted then
      new.recorded_by := auth.uid();
      if v_role = 'customer' then
        -- Customers may only SUBMIT an online payment reference for checking.
        if new.payment_type <> 'payment' or new.method = 'cash' then
          raise exception 'Customers can only submit online payment references.' using errcode = '42501';
        end if;
        new.status      := 'pending';
        new.verified_by := null;
        new.verified_at := null;
        new.paid_at     := now();
      elsif v_role <> 'admin' or v_role is null then
        raise exception 'Only an administrator can record payments.' using errcode = '42501';
      end if;
    end if;
    if new.payment_type = 'payment' and v_status = 'cancelled' then
      raise exception 'Cannot accept payment for a cancelled order.';
    end if;
  else
    -- UPDATE: financial facts are immutable; only the verification decision changes.
    if new.order_id <> old.order_id or new.payment_type <> old.payment_type
       or new.amount <> old.amount or new.method <> old.method
       or new.reference_no is distinct from old.reference_no
       or new.recorded_by is distinct from old.recorded_by
       or new.created_at <> old.created_at then
      raise exception 'Payment details cannot be edited. Reject it and record a new one instead.';
    end if;
    if old.status = 'verified' and new.status <> 'verified' and not v_trusted then
      raise exception 'A verified payment cannot be un-verified. Record a refund instead.';
    end if;
    if old.status = 'rejected' and new.status <> 'rejected' and not v_trusted then
      raise exception 'A rejected payment cannot be reopened. Ask the customer to submit again.';
    end if;
  end if;

  -- Stamp verification.
  if new.status = 'verified' and (tg_op = 'INSERT' or old.status <> 'verified') then
    new.verified_by := coalesce(auth.uid(), new.verified_by);
    new.verified_at := now();
    if new.verified_by is null then
      raise exception 'verified_by is required for verified payments.';
    end if;
  end if;

  -- Amount limits are checked when money actually counts (verified).
  if new.status = 'verified' and (tg_op = 'INSERT' or old.status <> 'verified') then
    v_due  := private.order_amount_due(new.order_id);
    v_paid := private.order_net_paid(new.order_id);
    if new.payment_type = 'payment' and v_paid + new.amount > v_due then
      raise exception 'Payment of % exceeds the remaining balance of %.', new.amount, greatest(v_due - v_paid, 0);
    end if;
    if new.payment_type = 'refund' and new.amount > v_paid then
      raise exception 'Refund of % exceeds the amount paid (%).', new.amount, v_paid;
    end if;
  end if;

  return new;
end;
$$;

create trigger payments_before_write
  before insert or update on public.payments
  for each row execute function private.payments_before_write();

-- -----------------------------------------------------------------------------
-- 3.10 Assignments: only staff accounts can be assigned; notify the staff member
-- -----------------------------------------------------------------------------
create or replace function private.order_assignments_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles p
                 where p.id = new.staff_id and p.role = 'staff' and p.is_active) then
    raise exception 'Orders can only be assigned to active staff accounts.';
  end if;
  if tg_op = 'UPDATE' and (new.order_id <> old.order_id or new.staff_id <> old.staff_id) then
    raise exception 'Create a new assignment instead of moving an existing one.';
  end if;
  if tg_op = 'INSERT' then
    new.assigned_at := now();
    if not private.is_trusted_backend() then
      new.assigned_by := auth.uid();
    end if;
  end if;
  return new;
end;
$$;

create trigger order_assignments_before_write
  before insert or update on public.order_assignments
  for each row execute function private.order_assignments_before_write();

create or replace function private.order_assignments_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (recipient_id, order_id, title, message)
  select new.staff_id, new.order_id, 'New assignment',
         'You were assigned to ' || replace(new.task, '_', ' ') || ' for order ' || o.reference_no || '.'
  from public.orders o where o.id = new.order_id;
  return new;
end;
$$;

create trigger order_assignments_after_insert
  after insert on public.order_assignments
  for each row execute function private.order_assignments_after_insert();


-- =============================================================================
-- 4. APPLICATION FUNCTIONS (callable from the website) AND REPORTING VIEWS
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 4.1 place_order — create an order and its service lines in ONE transaction.
--     SECURITY INVOKER (the default): runs as the logged-in user, so every RLS
--     policy and trigger above still applies.
--     Idempotent: calling it twice with the same p_client_request_id returns
--     the first order instead of creating a duplicate.
--
--     p_items example: '[{"service_id":"…","estimated_quantity":5,"notes":"…"}]'
-- -----------------------------------------------------------------------------
create or replace function public.place_order(
  p_client_request_id    uuid,
  p_items                jsonb,
  p_release_method       text        default 'pickup',
  p_delivery_address     text        default null,
  p_preferred_schedule   timestamptz default null,
  p_special_instructions text        default null,
  p_customer_id          uuid        default null      -- staff/admin walk-in orders only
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

  insert into public.orders (customer_id, client_request_id, release_method, delivery_address,
                             preferred_schedule, special_instructions)
  values (v_customer, p_client_request_id, coalesce(p_release_method, 'pickup'),
          nullif(trim(p_delivery_address), ''), p_preferred_schedule,
          nullif(trim(p_special_instructions), ''))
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
    -- Two identical requests arrived at the same moment: return the winner.
    select * into v_order from public.orders
    where customer_id = v_customer and client_request_id = p_client_request_id;
    if found then return v_order; end if;
    raise;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4.2 update_order_status — change status with optional remarks/reason.
--     Also SECURITY INVOKER: RLS decides whether the user may update the order,
--     the orders_before_update trigger decides whether the transition is valid,
--     and orders_after_write records the history with these remarks.
-- -----------------------------------------------------------------------------
create or replace function public.update_order_status(
  p_order_id   uuid,
  p_new_status text,
  p_remarks    text default null,
  p_reason     text default null           -- required for 'cancelled' and 'on_hold'
)
returns public.orders
language plpgsql
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  perform set_config('app.status_remarks', coalesce(left(p_remarks, 500), ''), true);  -- true = this transaction only

  update public.orders
  set status        = p_new_status,
      cancel_reason = case when p_new_status = 'cancelled' then nullif(trim(p_reason), '') else cancel_reason end,
      hold_reason   = case when p_new_status = 'on_hold'   then nullif(trim(p_reason), '') else hold_reason end
  where id = p_order_id
  returning * into v_order;

  if not found then
    raise exception 'Order not found or you are not allowed to update it.' using errcode = '42501';
  end if;
  return v_order;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4.3 VIEW order_financials — totals and PAYMENT STATUS computed live.
--     security_invoker = true → the view respects the caller's RLS, so a
--     customer only sees their own orders' figures.
-- -----------------------------------------------------------------------------
create or replace view public.order_financials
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
         o.discount_amount,
         greatest(coalesce(l.subtotal, 0) - o.discount_amount, 0)::numeric(10,2) as total_due,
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

comment on view public.order_financials is 'Per-order subtotal, total due, payments, balance and derived payment status (unpaid / partially_paid / paid / refunded).';

-- -----------------------------------------------------------------------------
-- 4.4 VIEW daily_revenue — verified money in/out per day (Philippine date).
--     Only administrators get rows.
-- -----------------------------------------------------------------------------
create or replace view public.daily_revenue
with (security_invoker = true)
as
select (p.paid_at at time zone 'Asia/Manila')::date                                   as revenue_date,
       count(*) filter (where p.payment_type = 'payment')                             as payment_count,
       coalesce(sum(p.amount) filter (where p.payment_type = 'payment'), 0)::numeric(12,2) as gross_collected,
       coalesce(sum(p.amount) filter (where p.payment_type = 'refund'), 0)::numeric(12,2)  as refunds,
       coalesce(sum(case when p.payment_type = 'payment' then p.amount else -p.amount end), 0)::numeric(12,2) as net_revenue
from public.payments p
where p.status = 'verified'
  and (select private.is_admin())
group by 1;

-- -----------------------------------------------------------------------------
-- 4.5 get_admin_dashboard_summary — all KPI numbers in one call (admin only).
--     SECURITY INVOKER: it runs with the caller's RLS. An admin can already
--     read every order and payment, so the numbers are shop-wide; for anyone
--     else the first line refuses (and RLS would hide the data anyway).
-- -----------------------------------------------------------------------------
create or replace function public.get_admin_dashboard_summary(
  p_from date default null,   -- inclusive, Philippine date; default = first day of this month
  p_to   date default null    -- inclusive; default = today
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
    'orders_in_period',    (select count(*) from public.orders o
                            where (o.created_at at time zone 'Asia/Manila')::date between v_from and v_to),
    'orders_today',        (select count(*) from public.orders o
                            where (o.created_at at time zone 'Asia/Manila')::date = v_today),
    'pending_acceptance',  (select count(*) from public.orders o where o.status = 'submitted'),
    'in_process',          (select count(*) from public.orders o
                            where o.status in ('accepted', 'received', 'inspected', 'processing', 'quality_check')),
    'ready_for_release',   (select count(*) from public.orders o where o.status in ('ready_for_pickup', 'out_for_delivery')),
    'on_hold',             (select count(*) from public.orders o where o.status = 'on_hold'),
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
                                  limit 5) t)
  ) into v_result;

  return v_result;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4.6 get_staff_dashboard_summary — counts for the logged-in staff member.
--     SECURITY INVOKER: RLS already limits orders to the ones assigned to them.
-- -----------------------------------------------------------------------------
create or replace function public.get_staff_dashboard_summary()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'assigned_active', count(*) filter (where o.status not in ('released', 'cancelled')),
    'to_receive',      count(*) filter (where o.status in ('accepted', 'received')),
    'processing',      count(*) filter (where o.status in ('inspected', 'processing')),
    'quality_check',   count(*) filter (where o.status = 'quality_check'),
    'ready',           count(*) filter (where o.status in ('ready_for_pickup', 'out_for_delivery')),
    'on_hold',         count(*) filter (where o.status = 'on_hold'),
    'completed_today', count(*) filter (where o.status = 'released'
                                        and (o.released_at at time zone 'Asia/Manila')::date
                                            = (now() at time zone 'Asia/Manila')::date)
  )
  from public.orders o
  where private.is_assigned_to_order(o.id);
$$;


-- =============================================================================
-- 5. ROW LEVEL SECURITY
-- =============================================================================
-- With RLS enabled and no matching policy, PostgreSQL denies the operation
-- (rows are invisible / writes fail). Policies only ADD permissions.
--   USING      → which existing rows the user may see / update / delete
--   WITH CHECK → what the new or changed row must look like
-- "(select auth.uid())" is wrapped in a SELECT so PostgreSQL evaluates it once
-- per statement instead of once per row (Supabase performance guidance).
-- =============================================================================

alter table public.profiles          enable row level security;
alter table public.services          enable row level security;
alter table public.orders            enable row level security;
alter table public.order_services    enable row level security;
alter table public.laundry_intakes   enable row level security;
alter table public.order_status_logs enable row level security;
alter table public.payments          enable row level security;
alter table public.order_assignments enable row level security;
alter table public.notifications     enable row level security;
alter table public.operating_hours   enable row level security;

-- ---------------- profiles ----------------
create policy "profiles: read own, assigned customers (staff), all (admin)"
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or (select private.is_admin())
    or private.staff_can_view_profile(id)
  );

-- No INSERT policy: profiles are created only by the sign-up trigger.

create policy "profiles: users update own, admins update any"
  on public.profiles for update to authenticated
  using      (id = (select auth.uid()) or (select private.is_admin()))
  with check (id = (select auth.uid()) or (select private.is_admin()));
  -- Which COLUMNS may change is enforced by trigger profiles_before_update.

-- No DELETE policy: accounts are removed from Supabase Auth (cascade) by the owner.

-- ---------------- services ----------------
create policy "services: visitors read active services"
  on public.services for select to anon
  using (is_active);

create policy "services: users read active, admins read all"
  on public.services for select to authenticated
  using (is_active or (select private.is_admin()));

create policy "services: admins insert"
  on public.services for insert to authenticated
  with check ((select private.is_admin()));

create policy "services: admins update"
  on public.services for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "services: admins delete"
  on public.services for delete to authenticated
  using ((select private.is_admin()));
  -- A service already used in an order cannot be deleted (FK RESTRICT): deactivate it instead.

-- ---------------- orders ----------------
create policy "orders: read own, assigned, encoded or all for admin"
  on public.orders for select to authenticated
  using (
    customer_id = (select auth.uid())
    or (select private.is_admin())
    or private.is_assigned_to_order(id)
    or (created_by = (select auth.uid()) and (select private.is_staff()))
  );

create policy "orders: customers create own, staff/admin create walk-ins"
  on public.orders for insert to authenticated
  with check (
    (customer_id = (select auth.uid()) and (select private.current_app_role()) = 'customer')
    or (select private.is_admin())
    or (select private.is_staff())
  );

create policy "orders: customer own submitted, staff assigned, admin all"
  on public.orders for update to authenticated
  using (
    (customer_id = (select auth.uid()) and status = 'submitted')
    or (select private.is_admin())
    or private.is_assigned_to_order(id)
  )
  with check (
    customer_id = (select auth.uid())
    or (select private.is_admin())
    or private.is_assigned_to_order(id)
  );

create policy "orders: admins delete cancelled orders only"
  on public.orders for delete to authenticated
  using ((select private.is_admin()) and status = 'cancelled');

-- ---------------- order_services ----------------
create policy "order_services: read lines of accessible orders"
  on public.order_services for select to authenticated
  using (private.can_access_order(order_id));

create policy "order_services: add lines to own draft order or as admin"
  on public.order_services for insert to authenticated
  with check (private.can_edit_draft_order(order_id) or (select private.is_admin()));

create policy "order_services: update own draft, assigned staff, or admin"
  on public.order_services for update to authenticated
  using (
    private.can_edit_draft_order(order_id)
    or private.is_assigned_to_order(order_id)
    or (select private.is_admin())
  )
  with check (
    private.can_edit_draft_order(order_id)
    or private.is_assigned_to_order(order_id)
    or (select private.is_admin())
  );

create policy "order_services: remove from own draft order or as admin"
  on public.order_services for delete to authenticated
  using (private.can_edit_draft_order(order_id) or (select private.is_admin()));

-- ---------------- laundry_intakes ----------------
create policy "laundry_intakes: read for accessible orders"
  on public.laundry_intakes for select to authenticated
  using (private.can_access_order(order_id));

create policy "laundry_intakes: assigned staff or admin record intake"
  on public.laundry_intakes for insert to authenticated
  with check (private.is_assigned_to_order(order_id) or (select private.is_admin()));

create policy "laundry_intakes: assigned staff or admin correct intake"
  on public.laundry_intakes for update to authenticated
  using      (private.is_assigned_to_order(order_id) or (select private.is_admin()))
  with check (private.is_assigned_to_order(order_id) or (select private.is_admin()));

create policy "laundry_intakes: admins delete"
  on public.laundry_intakes for delete to authenticated
  using ((select private.is_admin()));

-- ---------------- order_status_logs ----------------
create policy "order_status_logs: read history of accessible orders"
  on public.order_status_logs for select to authenticated
  using (private.can_access_order(order_id));
-- No INSERT / UPDATE / DELETE policies: the history is written only by the
-- orders_after_write trigger and can never be edited from the website.

-- ---------------- payments ----------------
create policy "payments: read payments of accessible orders"
  on public.payments for select to authenticated
  using (private.can_access_order(order_id));

create policy "payments: customer submits pending for own order, admin any"
  on public.payments for insert to authenticated
  with check (
    (select private.is_admin())
    or (private.is_order_owner(order_id)
        and status = 'pending'
        and payment_type = 'payment'
        and verified_by is null)
  );

create policy "payments: admins verify or reject"
  on public.payments for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
-- No DELETE policy: financial records are never deleted (reject or refund instead).

-- ---------------- order_assignments ----------------
create policy "order_assignments: staff read own, admins read all"
  on public.order_assignments for select to authenticated
  using (staff_id = (select auth.uid()) or (select private.is_admin()));

create policy "order_assignments: admins assign"
  on public.order_assignments for insert to authenticated
  with check ((select private.is_admin()));

create policy "order_assignments: admins update"
  on public.order_assignments for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "order_assignments: admins delete"
  on public.order_assignments for delete to authenticated
  using ((select private.is_admin()));

-- ---------------- notifications ----------------
create policy "notifications: users read own"
  on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));

create policy "notifications: users mark own as read"
  on public.notifications for update to authenticated
  using (recipient_id = (select auth.uid())) with check (recipient_id = (select auth.uid()));
  -- Column privilege below limits UPDATE to the is_read column only.

create policy "notifications: users delete own"
  on public.notifications for delete to authenticated
  using (recipient_id = (select auth.uid()));
-- No INSERT policy: notifications are created by triggers only.

-- ---------------- operating_hours ----------------
create policy "operating_hours: everyone reads"
  on public.operating_hours for select to anon, authenticated
  using (true);

create policy "operating_hours: admins insert"
  on public.operating_hours for insert to authenticated
  with check ((select private.is_admin()));

create policy "operating_hours: admins update"
  on public.operating_hours for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "operating_hours: admins delete"
  on public.operating_hours for delete to authenticated
  using ((select private.is_admin()));


-- =============================================================================
-- 6. PRIVILEGES (defense in depth on top of RLS)
-- =============================================================================

-- Private helper schema: usable inside policies, not exposed through the API.
revoke all on schema private from public;
grant usage on schema private to authenticated;
revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- Anonymous visitors may only read the public catalogue.
revoke all on all tables in schema public from anon;
grant select on public.services, public.operating_hours to anon;
revoke all on function public.place_order(uuid, jsonb, text, text, timestamptz, text, uuid) from public, anon;
revoke all on function public.update_order_status(uuid, text, text, text) from public, anon;
revoke all on function public.get_admin_dashboard_summary(date, date) from public, anon;
revoke all on function public.get_staff_dashboard_summary() from public, anon;
grant execute on function public.place_order(uuid, jsonb, text, text, timestamptz, text, uuid) to authenticated;
grant execute on function public.update_order_status(uuid, text, text, text) to authenticated;
grant execute on function public.get_admin_dashboard_summary(date, date) to authenticated;
grant execute on function public.get_staff_dashboard_summary() to authenticated;

-- The audit log is read-only for website users.
revoke insert, update, delete, truncate on public.order_status_logs from authenticated;

-- Notifications: users may only flip is_read.
revoke insert, update, truncate on public.notifications from authenticated;
grant update (is_read) on public.notifications to authenticated;

-- Generated / server-managed columns cannot be written from the website.
revoke truncate on all tables in schema public from authenticated;
grant usage on sequence public.order_reference_seq to authenticated;

-- =============================================================================
-- END OF SCHEMA
-- =============================================================================

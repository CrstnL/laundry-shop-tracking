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

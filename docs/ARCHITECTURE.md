# Laundry Shop Order and Tracking System — Architecture (Part 1)

This document explains the design **before** the code: the architecture, the
database tables, the relationships, the ERD, and the security approach.
Everything here matches `supabase/schema.sql`.

---

## 1. Architecture overview

```
┌──────────────────────────── Browser ────────────────────────────┐
│ Next.js pages (React Server + Client Components, Tailwind, UI)  │
│ Uses ONLY the public anon/publishable key                       │
└───────────────┬─────────────────────────────────────────────────┘
                │ HTTPS (cookies hold the Supabase session)
┌───────────────▼────────────── Vercel ───────────────────────────┐
│ Next.js server: Server Components, Server Actions, src/proxy.ts │
│  • proxy.ts refreshes the session cookie on every request       │
│  • requireRole() checks the role on the server before rendering │
└───────────────┬─────────────────────────────────────────────────┘
                │ supabase-js (user's JWT attached)
┌───────────────▼────────────── Supabase ─────────────────────────┐
│ Auth (auth.users)  →  trigger creates public.profiles row        │
│ PostgreSQL: tables, constraints, triggers, functions, views     │
│ Row Level Security on EVERY table = the real security boundary  │
└─────────────────────────────────────────────────────────────────┘
```

Key idea: **the database protects itself.** Even if someone skips the website
and calls the Supabase API directly with their own login token, Row Level
Security (RLS) and triggers still decide what they can read and change. The
frontend only hides buttons for convenience.

### Folder structure

See the "Project structure" section of the [README](../README.md#project-structure).

---

## 2. Database tables

All money uses `NUMERIC(10,2)`; weights use `NUMERIC(8,2)`; all timestamps are
`TIMESTAMPTZ` (stored in UTC, displayed in Asia/Manila).

| # | Table | Purpose |
|---|-------|---------|
| 1 | `profiles` | One row per user account (1:1 with `auth.users`). Name, phone, address, **role** (`customer`, `staff`, `admin`), active flag. |
| 2 | `services` | Laundry services and add-ons with pricing unit (`per_kg`, `per_piece`, `per_load`, `flat`, `quotation`), current rate, minimum charge, turnaround hours, availability. |
| 3 | `orders` | The order header: unique reference number, customer, release method, preferred schedule, instructions, status, discount, cancel/hold reasons. |
| 4 | `order_services` | **Junction table (M:N orders ↔ services).** One line per service in an order with the *applied* (snapshot) rate, estimated and confirmed quantity, and computed line total. |
| 5 | `laundry_intakes` | One row per bag received: bag label, actual weight, item count, inspection notes, receiving staff. |
| 6 | `order_status_logs` | Immutable history of every status change (old status, new status, who, when, remarks). |
| 7 | `payments` | Payments and refunds: amount, method, transaction reference, verification status, cashier, date. |
| 8 | `order_assignments` | **Second junction (M:N orders ↔ staff profiles).** Which staff member handles which task on which order. |
| 9 | `notifications` | In-app messages to users (e.g. "Your order is ready for pickup"). |
| 10 | `operating_hours` | Shop opening/closing time per day of week. |

### Why there is no `total_amount` or `payment_status` column on `orders`

Both values can be **calculated** from other tables:

* order total = sum of `order_services.line_total` − `orders.discount_amount`
* payment status = compare verified payments − refunds against the total

Storing them would create a transitive dependency (breaks 3NF) and they could
drift out of sync. Instead the view **`order_financials`** computes them
live. This keeps payment status separate from order status, exactly as the
specification requires.

`order_services.line_total` *is* stored, but as a PostgreSQL
`GENERATED ALWAYS AS (...) STORED` column: the database computes it from the
same row and nobody can write a wrong value into it, so no update anomaly is
possible.

### Why the rate is copied into `order_services`

`order_services.applied_rate` is a **snapshot** of `services.rate` at the time
of ordering (copied by a trigger). It is not duplicate data: it records the
price that was *agreed for that order*. When the admin later changes the
service price, old orders keep their original price.

---

## 3. Relationships and cardinality

| Relationship | Type | FK / ON DELETE | Meaning |
|---|---|---|---|
| `auth.users` → `profiles` | 1 : 1 | `profiles.id` CASCADE | Each login has exactly one profile. |
| `profiles` → `orders` (customer) | 1 : 0..N | `orders.customer_id` RESTRICT | A customer can have many orders; a customer with orders cannot be deleted (history is kept). |
| `orders` ↔ `services` via `order_services` | M : N | `order_id` CASCADE, `service_id` RESTRICT | An order has 1..N services; a service appears in 0..N orders. A used service cannot be deleted, only deactivated. |
| `orders` → `laundry_intakes` | 1 : 0..N | CASCADE | An order may arrive in several bags. |
| `orders` → `order_status_logs` | 1 : 1..N | CASCADE | Every order has at least its "submitted" log. |
| `orders` → `payments` | 1 : 0..N | RESTRICT | Partial payments and refunds; an order with payments cannot be deleted. |
| `orders` ↔ `profiles` (staff) via `order_assignments` | M : N | `order_id` CASCADE, `staff_id` RESTRICT | Several staff can work on one order; one staff works on many orders. |
| `profiles` → `laundry_intakes.received_by` | 1 : 0..N | RESTRICT | Who weighed/inspected. |
| `profiles` → `order_status_logs.changed_by` | 1 : 0..N | SET NULL | Who changed a status. |
| `profiles` → `payments.recorded_by / verified_by` | 1 : 0..N | SET NULL | Who submitted / verified. |
| `profiles` → `notifications` | 1 : 0..N | CASCADE | A user's inbox. |
| `orders` → `notifications` | 1 : 0..N | CASCADE | Notification about an order. |

`operating_hours` is a stand-alone lookup table (no foreign keys).

---

## 4. ERD (Crow's Foot)

Mermaid version (renders on GitHub). A dbdiagram.io (DBML) version for the
printed, high-resolution ERD is in `docs/erd.dbml`.

```mermaid
erDiagram
    PROFILES ||--o{ ORDERS : "places"
    ORDERS ||--|{ ORDER_SERVICES : "contains"
    SERVICES ||--o{ ORDER_SERVICES : "is ordered in"
    ORDERS ||--o{ LAUNDRY_INTAKES : "received as"
    PROFILES ||--o{ LAUNDRY_INTAKES : "receives"
    ORDERS ||--|{ ORDER_STATUS_LOGS : "has history"
    PROFILES |o--o{ ORDER_STATUS_LOGS : "changes"
    ORDERS ||--o{ PAYMENTS : "is paid by"
    PROFILES |o--o{ PAYMENTS : "records/verifies"
    ORDERS ||--o{ ORDER_ASSIGNMENTS : "is assigned"
    PROFILES ||--o{ ORDER_ASSIGNMENTS : "works on"
    PROFILES ||--o{ NOTIFICATIONS : "receives"
    ORDERS |o--o{ NOTIFICATIONS : "is about"

    PROFILES {
        uuid id PK "FK auth.users"
        text full_name
        text email UK
        text phone
        text address
        text role "customer|staff|admin"
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }
    SERVICES {
        uuid id PK
        text name UK
        text description
        text category "main|add_on"
        text pricing_unit "per_kg|per_piece|per_load|flat|quotation"
        numeric rate
        numeric minimum_charge
        int turnaround_hours
        boolean is_active
    }
    ORDERS {
        uuid id PK
        text reference_no UK
        uuid customer_id FK
        uuid client_request_id "UK with customer_id"
        text release_method "pickup|delivery"
        text delivery_address
        timestamptz preferred_schedule
        text special_instructions
        text status
        numeric discount_amount
        text cancel_reason
        text hold_reason
        timestamptz estimated_completion
        uuid created_by FK
        timestamptz released_at
    }
    ORDER_SERVICES {
        uuid id PK
        uuid order_id FK "UK with service_id"
        uuid service_id FK
        text pricing_unit "snapshot"
        numeric applied_rate "snapshot"
        numeric applied_minimum_charge "snapshot"
        numeric estimated_quantity
        numeric confirmed_quantity
        numeric line_total "generated"
    }
    LAUNDRY_INTAKES {
        uuid id PK
        uuid order_id FK "UK with bag_label"
        text bag_label
        numeric weight_kg
        int item_count
        text inspection_notes
        uuid received_by FK
        timestamptz received_at
    }
    ORDER_STATUS_LOGS {
        bigint id PK
        uuid order_id FK
        text from_status
        text to_status
        uuid changed_by FK
        text remarks
        timestamptz created_at
    }
    PAYMENTS {
        uuid id PK
        uuid order_id FK
        text payment_type "payment|refund"
        numeric amount
        text method
        text reference_no
        text status "pending|verified|rejected"
        uuid recorded_by FK
        uuid verified_by FK
        timestamptz paid_at
    }
    ORDER_ASSIGNMENTS {
        uuid id PK
        uuid order_id FK
        uuid staff_id FK
        text task "intake|processing|quality_check|release"
        uuid assigned_by FK
        boolean is_active
    }
    NOTIFICATIONS {
        uuid id PK
        uuid recipient_id FK
        uuid order_id FK
        text title
        text message
        boolean is_read
    }
    OPERATING_HOURS {
        smallint day_of_week PK
        time opens_at
        time closes_at
        boolean is_closed
    }
```

---

## 5. Order workflow (enforced by a trigger)

```
submitted → accepted → received → inspected → processing → quality_check → ready_for_pickup → released
                                                   ▲              │                │
                                                   └── rework ────┘                └→ out_for_delivery → released
Any active stage → on_hold (reason required) → back to the stage it was paused at
submitted / accepted / received / inspected → cancelled (reason required)
released and cancelled are final.
```

Rules checked by `orders_before_update` trigger:

* Only valid transitions are allowed (table above).
* `accepted` and `cancelled` (after submission) are admin-only; a customer may
  cancel only while the order is still `submitted`.
* `inspected` requires at least one intake (bag) record and a confirmed
  quantity (or quoted rate) on every service line → the final charge is known.
* `released` requires the balance to be fully paid.
* Each change is written to `order_status_logs` automatically, with the user
  and optional remarks, and the customer gets a notification at milestones.

Payment status (`unpaid`, `partially_paid`, `paid`, `refunded`) is calculated by
the `order_financials` view and is completely separate from order status.

---

## 6. Authentication and roles

* **Supabase Auth** handles passwords (hashed with bcrypt by Supabase), email
  confirmation, password recovery, and JWT sessions.
* `@supabase/ssr` stores the session in HTTP-only cookies so the Next.js
  server can read it. `src/proxy.ts` refreshes the session on every request.
* Trigger `on_auth_user_created` → `handle_new_user()` inserts the
  `profiles` row **always with role `customer`**, even if a malicious sign-up
  request sends `role: "admin"` in its metadata.
* After login the server reads `profiles.role` and redirects:
  `customer → /customer`, `staff → /staff`, `admin → /admin`.
* Each dashboard layout calls `requireRole([...])` on the server. A customer
  who types `/admin` in the address bar is redirected before anything renders.
* **Role assignment:** the first admin is promoted once in the Supabase SQL
  Editor (documented in the README). After that only an admin can change a
  role, and the `profiles_before_update` trigger blocks everyone else
  (including users editing their own profile) from changing `role`,
  `is_active` or `email`. An admin also cannot change their own role, so the
  shop cannot lock itself out by accident.

---

## 7. Security approach (RLS)

* RLS is enabled on **all 10 tables**. With RLS on and no matching policy,
  PostgreSQL returns zero rows / rejects the write (deny by default).
* Helper functions in a separate `private` schema (not exposed by the API):
  `private.current_app_role()`, `private.is_admin()`, `private.is_staff()`,
  `private.is_order_owner(order_id)`, `private.is_assigned_to_order(order_id)`.
  They are `SECURITY DEFINER` with an empty `search_path`, so a policy on
  `profiles` can look up the caller's role **without re-triggering the
  `profiles` policy** (this prevents the "infinite recursion" RLS error).
* Summary of access:

| Table | Customer | Staff | Admin |
|---|---|---|---|
| profiles | own row (edit name/phone/address only) | own row + customers of assigned orders | all |
| services | active services (also public) | active services | full CRUD |
| orders | own; create; edit/cancel only while `submitted` | assigned orders; status/notes updates | all |
| order_services | own order lines; add/remove while `submitted` | lines of assigned orders; confirm quantity | all |
| laundry_intakes | read own | create/edit for assigned orders | all |
| order_status_logs | read own | read assigned | read all — **nobody can insert/edit/delete directly** |
| payments | read own; submit *pending* online payment reference | read assigned (to check balance at release) | full; verify/refund |
| order_assignments | — | read own | full |
| notifications | own; may only change `is_read` | same | same + all |
| operating_hours | read (also public) | read | full |

* Writes that need extra checks (columns a role may change, valid status
  transitions, payment limits) are enforced by `BEFORE` triggers, which run
  for every request regardless of which website or tool sent it.
* The service-role key is **never** used in the browser and is not needed for
  Part 1 at all.

---

## 8. Part 2 application architecture

- **Reads** happen in Server Components with the user's own Supabase session
  (`src/lib/data/*`). Filtering, searching and pagination run in PostgreSQL
  (`.ilike`, `.in`, `.range`), never on arrays in the browser.
- **Writes** go through Server Actions (`src/lib/actions/*`). Each action checks
  the role with `requireRole()`, validates input with Zod, and then calls
  Supabase with the same session, so RLS and triggers check everything again.
- **Business rules live in the database** (status transitions, QC gate, schedule
  rules, fee calculation, notifications), so a forged request cannot skip them.
- **No service-role key.** Admin-created accounts use a session-less sign-up with
  the publishable key; the admin's own session then sets the role, which RLS and
  a trigger allow only for administrators.
- **Shared order workspace.** Admin and staff use one component
  (`components/orders/order-workspace.tsx`); buttons are hidden by role for
  convenience, but the database is the real gate.
- **Tracking timeline** (`lib/order-timeline.ts`) is built only from
  `order_status_logs` and `order_processing_updates`. Steps that do not apply
  (for example delivery for a pickup order) are left out, and no percentages are shown.
- **Printing** uses plain pages under `/print/*` and the browser's print dialog.
- **CSV export** is a route handler (`/admin/reports/export`) that returns the
  report as UTF-8 CSV with formula characters neutralised.

### Order lifecycle with Part 2

```
submitted → accepted → received → inspected → processing ──(steps: washing, drying, folding …)
                                                   ↓
                                            quality_check ──(6-point checklist)──► ready_for_pickup → [out_for_delivery] → released
                                                   ↑ failed + reprocess
on_hold is possible from accepted to ready and must resume to the paused stage;
cancel is possible until processing starts.
```

## 9. Part 3: two roles only (customer and administrator)

The system now has exactly two roles. The administrator does everything the
laundry staff role used to do (receive and weigh bags, confirm quantities,
record processing steps, run the quality check, release orders) in the same
order workspace at `/admin/orders/[id]`.

| Area | Change |
|---|---|
| Database | `supabase/schema_part3.sql`: `profiles.role` accepts only `customer` and `admin`; open staff assignments closed; existing staff accounts turned into deactivated customer accounts |
| Pages | `/staff/*` removed (404). Admin → Staff became Admin → Administrators (add admin, edit, remove admin access, deactivate) |
| Order workspace | "Assigned staff" section and assignment form removed; admin sees all processing and quality-check controls |
| Filters, dashboard, reports, CSV | Staff filter, staff workload and staff productivity removed |
| Security tests | 117 checks; new checks confirm the `staff` role cannot be stored and orders cannot be assigned |

Kept on purpose: the Part 1 `order_assignments` table and the staff helper
functions stay in the database for history. With no staff role they can never
match anyone, and the assignment trigger rejects every new row.

**Speed check (local copy, production build, median of 3 loads):** every
signed-in page answered in 70–200 ms; order actions (status change with
confirmation) completed in about 350 ms. The live site runs its server in
Singapore (`sin1`), the same region as the database, so each page's database
round trips stay short. The first request after the site has been idle can be
slower while Vercel starts the server.

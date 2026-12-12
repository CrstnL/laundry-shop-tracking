# Laundry Shop Order and Tracking System

A web-based management and order tracking system for a laundry shop. Customers
submit laundry orders and follow every processing stage; the administrator
receives, weighs, processes and quality-checks the laundry and manages orders,
services, prices, payments, customers and reports. Every order has a unique
reference number and a complete status and payment history.

> **Status: Part 2 built and deployed.** Public website, customer,
> and administrator modules run on the Part 1 database and were tested
> end to end against a local copy of it (see [Testing](#testing)). The
> production deployment on Vercel (Singapore region, next to the Supabase
> database) builds from `main`. Part 3 reduced the system to two roles,
> customer and administrator (`supabase/schema_part3.sql`).

| | |
|---|---|
| **Live URL** | https://laundry-shop-tracking.vercel.app |
| **Repository** | https://github.com/CrstnL/laundry-shop-tracking |
| **Roles** | Customer · Administrator |

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript |
| Styling / UI | Tailwind CSS 4, shadcn/ui components, Lucide icons |
| Backend | Supabase PostgreSQL 17, SQL triggers / functions / views |
| Auth | Supabase Auth (email + password) via `@supabase/ssr` cookie sessions |
| Security | Row Level Security on every table, column privileges, validation triggers |
| Validation | Zod (server side, inside Server Actions) + database CHECK constraints |
| Hosting | Vercel (app) + Supabase (database) |

## Features

**Accounts (Part 1)** — registration, login, logout, password recovery and reset,
role-based redirect, server-side route protection (`src/proxy.ts` +
`requireRole()` in each layout), profile page and password change.

**Public website** — hero, about, services loaded live from the database,
5-step "How it works", why choose us, contact and footer from editable shop
settings. Sample contact details are labelled as samples until the owner changes them.

**Customer**
- Dashboard: total, pending, processing and ready counts, recent orders, unread notifications
- Multi-step order form: services and add-ons → laundry details (bags, fragrance,
  instructions, handling notes) → schedule (drop-off or pickup, pickup or delivery,
  real time slots with capacity) → review with estimate → submit
- Duplicate-safe submit (one request id per form) and a unique reference number
- Tracking timeline built only from recorded status changes and processing steps
- Charges, payments, balance and printable receipt; order history with search and filters
- In-app notifications created by database triggers

**Administrator**
- Dashboard: 8 KPIs, daily and monthly order and revenue charts, status distribution,
  popular services, near-deadline orders, recent payments, alerts
- Orders: server-side search and filters (reference, customer, service, status,
  payment, dates) with pagination; walk-in orders; accept or reject; edit details;
  receive bags with weight, pieces, inspection and damage notes (with correction history);
  confirm quantities and quoted prices; status changes with confirmation;
  processing steps (washing, drying, folding, ironing, special treatment,
  packaging) saved with the name and time; a 6-point quality checklist that marks
  the order ready or returns it for reprocessing; hold and cancel with reasons;
  printable claim ticket and bag labels
- Services and prices (CRUD and availability; old orders keep their old rates)
- Customers (search, filter, order history, activate or deactivate)
- Administrators (create accounts, edit, remove admin access, activate or deactivate)
- Payments (cash, GCash, Maya, bank, card; verify or reject transfers; partial
  payments; refunds with reasons)
- Reports with date range and presets, charts, service popularity, outstanding balances, cancelled orders and CSV export
- Settings: shop details, booking rules, pickup and delivery with fee, notifications, opening hours

**Not included (needs an external service):** an online card or e-wallet payment
gateway, and SMS or email notifications. The administrator records payments; notifications
are in-app only. Supabase Auth still sends its own account emails.

## Database at a glance

| Table | Purpose |
|---|---|
| `profiles` | User accounts and roles (1:1 with `auth.users`) |
| `services` | Laundry services, add-ons and current prices |
| `orders` | Order header with unique reference number and status |
| `order_services` | **Junction** orders ↔ services, with price snapshot and quantities |
| `laundry_intakes` | Bags received: weight, item count, inspection notes |
| `order_status_logs` | Immutable status history |
| `payments` | Payments and refunds with verification |
| `order_assignments` | **Junction** orders ↔ staff (Part 1; unused since Part 3, kept for history) |
| `notifications` | In-app notifications |
| `operating_hours` | Shop schedule |
| `shop_settings` | Single-row shop details, booking rules and notification settings (Part 2) |
| `order_processing_updates` | Washing, drying, folding … steps recorded by the administrator (Part 2) |
| `quality_checks` | 6-point checklist before an order is ready (Part 2) |
| `laundry_intake_revisions` | Old values of corrected or deleted bag records (Part 2) |

ERD, relationships and security design: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).
Data dictionary, normalization proof (UNF → 3NF), SQL objects and RLS policies:
[`docs/DATABASE.md`](docs/DATABASE.md). Printable ERD source for dbdiagram.io:
[`docs/erd.dbml`](docs/erd.dbml).

## Project structure

```
supabase/
  schema.sql            Part 1 database script (tables → triggers → views → RLS)
  schema_part2.sql      Part 2 additions (settings, processing, QC, intake history, reports)
  schema_part3.sql      Part 3: two roles only (customer and admin)
  seed.sql              Sample services, icons and operating hours
  tests/rls_tests.sql   117 automated RLS and business-rule tests
src/
  proxy.ts              Session refresh + logged-out redirect (Next.js 16 "middleware")
  app/
    page.tsx            Public landing page
    (auth)/             login, register, forgot-password, reset-password + actions.ts
    auth/confirm        Handles links from Supabase emails
    dashboard/          Sends each user to their role dashboard
    customer/ admin/      Protected role areas (layout.tsx calls requireRole)
    admin/reports/export  CSV export (route handler, admin only)
    notifications/      In-app notifications for every role
    print/              Printable receipt, claim ticket and bag labels
    account/            Profile and password change
  components/ui         shadcn/ui components
  components/forms      FormField, SubmitButton, FormMessage
  components/common     ActionForm/Field, ConfirmAction, FormDialog, InlineAction, Pagination, Toaster
  components/orders     Order wizard, timeline, tables, filters, order workspace (admin)
  components/admin      Service, account and settings forms
  components/charts     Trend chart (Recharts) and ranked bars
  components/layout     DashboardShell, SidebarNav, StatCard, PageHeader
  components/site       Public header and footer
  lib/actions           Server Actions (orders, payments, services, users, settings, notifications)
  lib/data              Server-side queries (orders with filters, reports, settings)
  lib/supabase          Browser, server and proxy Supabase clients
  lib/auth.ts           getCurrentProfile(), requireRole()
  lib/roles.ts          Role labels, dashboard paths, permission map
  lib/validation        Zod schemas
  types/                Generated database types + shared app types
docs/                   Architecture, database design, ERD
```

## Local setup

**Requirements:** Node.js 20.9+ (22 LTS recommended), a free Supabase project.

1. **Clone and install**
   ```bash
   git clone https://github.com/CrstnL/laundry-shop-tracking.git
   cd laundry-shop-tracking
   npm install
   ```
2. **Create the database** — in Supabase Dashboard → SQL Editor, run in order:
   1. `supabase/schema.sql`
   2. `supabase/schema_part2.sql`
   3. `supabase/schema_part3.sql`
   4. `supabase/seed.sql`
   5. (optional) `supabase/tests/rls_tests.sql` → the final message must read
      `TEST REPORT: passed=117 failed=0`. It is raised as an error on purpose so
      the whole test transaction rolls back; nothing is saved.
3. **Environment variables** — copy `.env.example` to `.env.local` and fill in
   values from Supabase → Project Settings → API:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   NEXT_PUBLIC_SITE_URL=http://localhost:3000
   ```
   Never add the `service_role` / secret key: the app does not need it.
4. **Auth URLs** — Supabase → Authentication → URL Configuration:
   - Site URL: `http://localhost:3000` (later your Vercel URL)
   - Redirect URLs: `http://localhost:3000/**` and `https://<your-app>.vercel.app/**`
5. **Run**
   ```bash
   npm run dev     # http://localhost:3000
   npm run lint
   npm run build
   ```

## Creating admin accounts

Public sign-up always creates a **customer**. The database ignores any role sent
by the browser. To promote an account, run this in the Supabase SQL Editor
(it runs as the database owner, which is the authorized path):

```sql
update public.profiles set role = 'admin' where email = 'owner@example.com';
```

After the first admin exists, that admin can add more administrators (or remove
their access) in **Admin → Administrators**, and create customer accounts in
**Admin → Customers**. Only two roles exist: `customer` and `admin`.
Nobody can change their own role.

### Demo accounts for a presentation

Create two accounts through the normal **Register** page (use email addresses
you control), then promote one of them with the SQL above, for example
`Admin Demo` and `Customer Demo`. Do not put real passwords in the repository
or slides.

## Deploying to Vercel

1. Vercel → Add New Project → import `CrstnL/laundry-shop-tracking`
   (grant the Vercel GitHub app access to this repository if it is not listed).
2. Add the three environment variables above. Set `NEXT_PUBLIC_SITE_URL` to the
   production URL, e.g. `https://laundry-shop-tracking.vercel.app`.
3. Deploy, then add the production URL to Supabase Site URL and Redirect URLs.

## Security notes

- Only the publishable (anon) key reaches the browser; RLS protects all data.
- `.env*` files are git-ignored (except `.env.example`).
- Roles live in `public.profiles` and are checked on the server and in the database,
  never only by hiding buttons.

## Testing

| What | How | Result |
|---|---|---|
| Database rules and RLS | `supabase/tests/rls_tests.sql`: 117 checks for role isolation (only customer and admin can exist), status workflow, QC gate, payments, intake history, schedule rules and notifications | 117 passed, 0 failed |
| Customer flow | Browser test: register → order form with a real time slot → tracking → notifications → receipt | Passed |
| Admin flow | Accept → receive bag → confirm quantity → inspected → processing → washing, drying, folding → quality check → ready → cash payment → release; walk-in order; report CSV | Passed; values checked in the database |
| Security | Logged-out access to protected pages; a second customer opening another customer's order and receipt; customer opening admin pages; old `/staff` pages | Redirected or 404 in every case |
| Speed | Server response time of every page and of order actions, measured locally | See the Part 3 notes in `docs/ARCHITECTURE.md` |
| Responsive | Pages at 1280, 768 and 375/390 px | No horizontal overflow, no console errors |
| Build | `npm run lint`, `npx tsc --noEmit`, `npm run build` | Clean |

These tests ran against a local copy of the database (same SQL files). Test the
deployed site again after deployment.

## Screenshots

Taken from the app running against a local copy of the database with demo data.

| | |
|---|---|
| ![Home](docs/screenshots/01-home.png) Home | ![Home mobile](docs/screenshots/02-home-mobile.png) Home (mobile) |
| ![Customer dashboard](docs/screenshots/03-customer-dashboard.png) Customer dashboard | ![Order form](docs/screenshots/04-order-wizard.png) Order form |
| ![Tracking](docs/screenshots/05-order-tracking.png) Order tracking | ![Tracking mobile](docs/screenshots/07-tracking-mobile.png) Tracking (mobile) |
| ![Admin dashboard](docs/screenshots/08-admin-dashboard.png) Admin dashboard | ![Order workspace](docs/screenshots/10-admin-order-workspace.png) Order workspace |
| ![Orders](docs/screenshots/09-admin-orders.png) Orders with filters | ![Reports](docs/screenshots/13-admin-reports.png) Reports |
| ![Services](docs/screenshots/11-admin-services.png) Services and prices | ![Payments](docs/screenshots/12-admin-payments.png) Payments |
| ![Settings](docs/screenshots/14-admin-settings.png) Settings | ![Ticket](docs/screenshots/15-ticket-labels.png) Claim ticket and bag labels |
| ![Notifications](docs/screenshots/06-notifications.png) Notifications | |

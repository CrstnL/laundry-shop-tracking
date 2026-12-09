# Laundry Shop Order and Tracking System

A web-based management and order tracking system for a laundry shop. Customers
submit laundry orders and follow every processing stage; laundry staff receive,
weigh, process and quality-check assigned orders; the administrator manages
orders, services, prices, payments, staff and reports. Every order has a unique
reference number and a complete status and payment history.

> **Status: Part 1 complete** (project foundation, database, security,
> authentication). Order, service, payment and staff management screens
> (full CRUD, search and filters) are Part 2.

| | |
|---|---|
| **Live URL** | _added after the first Vercel deployment_ |
| **Repository** | https://github.com/CrstnL/laundry-shop-tracking |
| **Roles** | Customer · Laundry Staff · Administrator |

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

## Features in Part 1

- Customer registration, login, logout, password recovery and reset
- Role-based redirect after login (customer → `/customer`, staff → `/staff`, admin → `/admin`)
- Server-side route protection (`src/proxy.ts` + `requireRole()` in each layout)
- Customer, staff and admin dashboards with live figures from SQL functions/views
- Profile page (users can edit their name/phone/address but never their role)
- Public landing page with live service prices and opening hours
- Complete 3NF database with 10 tables, 2 junction tables, triggers, RPC functions,
  2 reporting views and RLS policies — verified by 90 automated tests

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
| `order_assignments` | **Junction** orders ↔ staff |
| `notifications` | In-app notifications |
| `operating_hours` | Shop schedule |

ERD, relationships and security design: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).
Data dictionary, normalization proof (UNF → 3NF), SQL objects and RLS policies:
[`docs/DATABASE.md`](docs/DATABASE.md). Printable ERD source for dbdiagram.io:
[`docs/erd.dbml`](docs/erd.dbml).

## Project structure

```
supabase/
  schema.sql            Complete database script (tables → triggers → views → RLS)
  seed.sql              Sample services and operating hours
  tests/rls_tests.sql   90 automated RLS and business-rule tests
src/
  proxy.ts              Session refresh + logged-out redirect (Next.js 16 "middleware")
  app/
    page.tsx            Public landing page
    (auth)/             login, register, forgot-password, reset-password + actions.ts
    auth/confirm        Handles links from Supabase emails
    dashboard/          Sends each user to their role dashboard
    customer/ staff/ admin/   Protected role areas (layout.tsx calls requireRole)
    account/            Profile page
  components/ui         shadcn/ui components
  components/forms      FormField, SubmitButton, FormMessage
  components/layout     DashboardShell, StatCard, PageHeader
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
   2. `supabase/seed.sql`
   3. (optional) `supabase/tests/rls_tests.sql` → the final message must read
      `TEST REPORT: passed=90 failed=0` (nothing is saved; see the file header).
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

## Creating admin and staff accounts

Public sign-up always creates a **customer**. The database ignores any role sent
by the browser. To promote an account, run this in the Supabase SQL Editor
(it runs as the database owner, which is the authorized path):

```sql
update public.profiles set role = 'admin' where email = 'owner@example.com';
update public.profiles set role = 'staff' where email = 'attendant@example.com';
```

After the first admin exists, role changes can also be made by that admin
(Part 2 adds the screen). Users can never change their own role.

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

## Screenshots

_Added in Part 2._

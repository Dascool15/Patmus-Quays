# SupplyBridge v2 — Complete B2B2C Platform (Next.js 15 + Supabase Auth & RLS + Stripe/Shippo)

## What's Included in v2
- `supabase/schema.sql`: Complete PostgreSQL schema, triggers, and Row-Level Security policies.
- `src/middleware.ts`: Supabase session refresh and protected route enforcement (`/dashboard`).
- `src/app/signup/page.tsx`: 4-role registration (`Wholesaler`, `Seller`, `Customer`, `Logistics`).
- `src/app/login/page.tsx` & `src/app/auth/callback/route.ts`: Email/password login and verification callback.
- `src/app/dashboard/page.tsx`: Authenticated workspace displaying the user's Supabase profile and role.
- `src/components/MarketplacePlatform.tsx`: Live Supabase-aware B2B2C platform with graceful demo fallback.

## Quick Setup
1. Paste `supabase/schema.sql` into **Supabase -> SQL Editor -> New Query** and click **Run**.
2. Copy `.env.example` to `.env.local` and paste your Supabase URL, Anon Key, and Service Role Key.
3. Run `npm install && npm run dev`.

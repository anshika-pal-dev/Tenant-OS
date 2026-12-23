# TenantOS Final Demo Script (M4 - Day 28)

## Pre-Demo Setup
- Ensure MongoDB Atlas (or local master + tenant DBs) is seeded with `company-a` (blue branding, logo A) and `company-b` (green branding, logo B)[cite: 10, 16, 25].
- Start the Express backend and Vite frontend using local subdomain hosts (`company-a.localhost`, `company-b.localhost`, or `1vh.me`)[cite: 5, 7, 16].
- Have browser tabs or API clients ready for Admin, Manager, and Viewer tokens[cite: 12, 13, 21].

## 1. Two Tenants & Dynamic Themes (1 min)
- Open `company-a` and `company-b` side by side on `/login` and `/dashboard`[cite: 5, 10, 16].
- Point out CSS variables (`--primary`, `--secondary`), logos, and app names loaded from `GET /api/tenant/branding`[cite: 8, 9, 10].

## 2. Security Audit & Tenant Isolation (1–2 min)
- Log in as a `company-a` user to obtain a tenant-scoped JWT[cite: 6, 10, 25].
- Replay that JWT against a `company-b` route (or run `scripts/securityAudit.js`) and confirm `403` rejection[cite: 10, 18].
- Show that tenant-scoped collections (`Users`, `Roles`, `FeatureFlags`) stay isolated per tenant database[cite: 8, 9, 12, 21].

## 3. RBAC & Feature Flags (1–2 min)
- Open `BrandingSettingsPage` and toggle a feature flag via `FeatureFlagToggles` (`PUT /api/flags/:key`)[cite: 12, 25].
- Refresh or inspect `GET /api/me/permissions` to verify `PermissionContext` and `useCan()` reflect effective permissions and enabled flags[cite: 13, 25].
- Compare Viewer vs. Admin UI access (restricted actions/links hidden via `useCan`)[cite: 12, 14, 23].

## 4. Billing & Usage Dashboard (1 min)
- Navigate to `BillingPage` to show the plan card, invoices section, and 7-day `UsageChart` backed by `GET /api/billing/usage`[cite: 14, 15, 25].
- Briefly mention the usage tracking middleware, metered Stripe subscription/webhook flow, and fallback state if the billing endpoint is offline[cite: 14, 15, 16].

## 5. Wrap-Up & Architecture Summary (30 sec)
- Recap the request flow: subdomain resolution -> pooled Mongoose `req.db` -> JWT `tenantId` check -> `authorize(action, resource)`[cite: 5, 8, 9, 10, 12].

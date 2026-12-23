# TenantOS Final Demo Script (M4 - Day 28)

## Pre-Demo Setup
- Ensure MongoDB Atlas (or local master + tenant DBs) is seeded with `company-a` (blue branding, logo A) and `company-b` (green branding, logo B).
- Start the Express backend and Vite frontend using local subdomain hosts (`company-a.localhost`, `company-b.localhost`, or `1vh.me`).
- Have browser tabs or API clients ready for Admin, Manager, and Viewer tokens.

## 1. Two Tenants & Dynamic Themes (1 min)
- Open `company-a` and `company-b` side by side on `/login` and `/dashboard`.
- Point out CSS variables (`--primary`, `--secondary`), logos, and app names loaded from `GET /api/tenant/branding`.

## 2. Security Audit & Tenant Isolation (1–2 min)
- Log in as a `company-a` user to obtain a tenant-scoped JWT.
- Replay that JWT against a `company-b` route (or run `scripts/securityAudit.js`) and confirm `403` rejection.
- Show that tenant-scoped collections (`Users`, `Roles`, `FeatureFlags`) stay isolated per tenant database.

## 3. RBAC & Feature Flags (1–2 min)
- Open `BrandingSettingsPage` and toggle a feature flag via `FeatureFlagToggles` (`PUT /api/flags/:key`).
- Refresh or inspect `GET /api/me/permissions` to verify `PermissionContext` and `useCan()` reflect effective permissions and enabled flags.
- Compare Viewer vs. Admin UI access (restricted actions/links hidden via `useCan`).

## 4. Billing & Usage Dashboard (1 min)
- Navigate to `BillingPage` to show the plan card, invoices section, and 7-day `UsageChart` backed by `GET /api/billing/usage`.
- Briefly mention the usage tracking middleware, metered Stripe subscription/webhook flow, and fallback state if the billing endpoint is offline.

## 5. Wrap-Up & Architecture Summary (30 sec)
- Recap the request flow: subdomain resolution -> pooled Mongoose `req.db` -> JWT `tenantId` check -> `authorize(action, resource)`.


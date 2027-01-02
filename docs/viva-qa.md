# TenantOS Mid Review Viva Q&A (Module M4)

## 1. What is TenantOS?
A multi-tenant B2B SaaS platform (React, Vite, Recharts, Express, MongoDB, Docker, Nginx) where multiple companies share one codebase while keeping each company's data, login, branding, and permissions completely isolated.

## 2. My Role (Module M4 — Full-Stack, Docs & Demo)
- **Auth & JWT:** Subdomain routing (`company-a.localhost`, `company-b.localhost`), user schema, password hashing, and `POST /api/auth/login` issuing 1-hour JWTs scoped to `userId`, `tenantId`, and `subdomain`.
- **Dynamic Branding:** `BrandingThemeProvider` loading `appName`, `logoUrl`, and `--primary` / `--secondary` CSS variables from `GET /api/tenant/branding`.
- **RBAC & Feature Flags:** `PermissionContext` + `useCan(action, resource)` (`GET /api/me/permissions`) and `FeatureFlagToggles` (`PUT /api/flags/:key`) with test coverage in `backend/tests/flags.test.js`.
- **Billing UI & Deployment:** `BillingPage.jsx` with 7-day Recharts `UsageChart.jsx` (plus graceful fallback data), Dockerfiles for backend and frontend, and all M4 reference docs.

## 3. What Makes TenantOS Stand Out?
1. **True Database-Level Isolation:** Each subdomain connects to its own isolated database (`req.db`), and cross-tenant JWT replays return `403 Forbidden`.
2. **Real-Time Dynamic Branding:** One shared frontend dynamically themes itself per tenant via CSS variables—no separate builds per client.
3. **Graceful Billing Fallback:** `BillingPage.jsx` stays functional with safe fallback data if `GET /api/billing/usage` is offline or unseeded.
4. **Production Packaging & Docs:** Includes Dockerfiles (Node/Express + Vite/Nginx), automated tests, and full architecture/API/env/review docs.

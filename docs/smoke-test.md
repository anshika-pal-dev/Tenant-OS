# TenantOS Smoke Test Log (Module M4)

Date: 2026-12-31
Branch: sreechaitanya
Remotes: infotact (Tenant-OS-M4), origin (Tenant-OS)

## Checks
1. **Subdomain & Login (`POST /api/auth/login`)**
   - Expected: 1-hour JWT scoped to `userId`, `tenantId`, and `subdomain` on `company-a.localhost`.
   - Status: [VERIFY LOCALLY]
2. **Cross-Tenant Isolation**
   - Expected: Replaying a `company-a` token against `company-b.localhost` returns `403 Forbidden`.
   - Status: [VERIFY LOCALLY]
3. **Dynamic Branding (`GET /api/tenant/branding`)**
   - Expected: `company-a.localhost` and `company-b.localhost` apply distinct `--primary` / `--secondary` CSS variables, app names, and logos.
   - Status: [VERIFY LOCALLY]
4. **RBAC & Feature Flags (`GET /api/me/permissions`, `GET/PUT /api/flags/:key`)**
   - Expected: Admin sees toggles; Viewer controls are hidden via `useCan()`; `backend/tests/flags.test.js` passes.
   - Status: [VERIFY LOCALLY]
5. **Billing & Fallback (`GET /api/billing/usage`)**
   - Expected: `BillingPage.jsx` renders 7-day `UsageChart.jsx` and falls back safely if unseeded.
   - Status: [VERIFY LOCALLY]
6. **Container / Build Check**
   - Expected: Backend and frontend/Nginx Dockerfiles build without errors.
   - Status: [VERIFY LOCALLY]

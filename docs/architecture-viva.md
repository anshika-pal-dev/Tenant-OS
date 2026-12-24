# TenantOS Architecture & Viva Quick Reference (M4)

## 1. End-to-End Request Lifecycle
1. **Subdomain Resolution:** Incoming request hostname (`company-a.localhost` / `company-b.localhost`) is parsed to identify the tenant slug.
2. **Database Connection Pooling:** Middleware resolves the tenant's isolated MongoDB connection and attaches it as `req.db`.
3. **JWT Tenant Isolation:** Auth middleware validates the 1-hour JWT and checks that `jwt.tenantId` matches the resolved subdomain tenant; cross-tenant token replay returns `403`.
4. **RBAC & Feature Flags:** `authorize(action, resource)` verifies role permissions and active feature flags before the controller executes.

## 2. Frontend Permissions & Feature Flags Flow
- **Context Provider:** `PermissionContext` fetches effective permissions and enabled flags from `GET /api/me/permissions`.
- **UI Gating:** Components use the `useCan(action, resource)` hook to conditionally render restricted controls, keeping Viewer vs. Admin UI access separated.
- **Live Toggles:** Admins toggle feature flags via `FeatureFlagToggles` on `BrandingSettingsPage` (`PUT /api/flags/:key`).

## 3. Dynamic Branding & Theming
- `BrandingThemeProvider` loads `appName`, `logoUrl`, and `primaryColor` from `GET /api/tenant/branding`.
- Themes are applied dynamically via CSS variables (`--primary`, `--secondary`) across `LoginPage`, `Navbar`, `Sidebar`, and `WelcomePage`.

## 4. Billing & Usage Dashboard
- `BillingPage.jsx` displays the current plan card, invoices section, and a 7-day Recharts `UsageChart.jsx`.
- Data is fetched from `GET /api/billing/usage` with a graceful fallback state if the billing endpoint is offline or unseeded.

## 5. Deployment Overview
- **Backend:** Containerized with `backend/Dockerfile` (Node.js / Express).
- **Frontend:** Containerized with `frontend/Dockerfile` (Vite build served via Nginx).
- **Reference Docs:** See `docs/deployment.md`, `docs/smoke-test.md`, and `docs/demo-script.md`.

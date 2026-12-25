# TenantOS API Reference & Troubleshooting (M4)

## 1. Core API Endpoints
| Method | Endpoint | Auth / Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Public (Tenant Subdomain) | Validates credentials and issues a 1-hour JWT scoped to `tenantId` & `subdomain`. |
| `GET` | `/api/tenant/branding` | Public / Tenant | Returns `appName`, `logoUrl`, and `primaryColor` for `BrandingThemeProvider`. |
| `GET` | `/api/me/permissions` | Authenticated | Returns effective RBAC permissions and active feature flags for `PermissionContext`. |
| `PUT` | `/api/flags/:key` | Admin Only | Toggles a tenant feature flag via `FeatureFlagToggles` on `BrandingSettingsPage`. |
| `GET` | `/api/billing/usage` | Authenticated | Returns 7-day usage metrics for `UsageChart.jsx` on `BillingPage.jsx` (falls back gracefully if offline/unseeded). |

## 2. Common Local Troubleshooting
- **Subdomain not resolving (`company-a.localhost`):** Verify `vite.config.js` host settings and check `docs/local-subdomains.md`.
- **`403 Forbidden` on authenticated requests:** Confirm the JWT `tenantId` matches the active request subdomain; cross-tenant token replay is intentionally blocked.
- **Billing chart shows mock data:** Expected when `GET /api/billing/usage` is unreachable or the tenant database isn't seeded yet.
- **Vite JSX transform errors:** Ensure files containing JSX syntax use the `.jsx` extension (e.g., `brandingTheme.jsx`).

## 3. Related Docs
- Architecture & Viva: `docs/architecture-viva.md`
- Deployment: `docs/deployment.md`
- Smoke Tests: `docs/smoke-test.md`
- Demo Script: `docs/demo-script.md`

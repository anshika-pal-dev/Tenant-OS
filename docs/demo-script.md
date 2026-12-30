# TenantOS Final Review Demo Script (Module M4)

## Pre-Demo Checks (5 Minutes Before Call)
- Start backend (`PORT=5000`) and Vite frontend (`5173`), or verify Docker/Nginx containers are up.
- Confirm `company-a.localhost` and `company-b.localhost` resolve to `127.0.0.1`.
- Open GitHub branch `sreechaitanya` (`infotact` and `origin`) and `docs/viva-qa.md` for quick reference.

## 4-Minute Walkthrough
1. **Multi-Tenant Auth & Isolation (~60s):** Log in on `company-a.localhost` via `POST /api/auth/login` (1h JWT with `userId`, `tenantId`, `subdomain`), then show that replaying it against `company-b.localhost` is rejected (`403 Forbidden`).
2. **Dynamic Branding (~45s):** Open `company-a.localhost` and `company-b.localhost` side by side to prove `BrandingThemeProvider` updates logo, app name, and `--primary` / `--secondary` CSS variables from one shared build.
3. **RBAC & Feature Flags (~60s):** Compare an Admin vs. Viewer session (`GET /api/me/permissions`, `useCan()`), then toggle a flag via `PUT /api/flags/:key` and reference `backend/tests/flags.test.js`.
4. **Billing & Packaging (~75s):** Open `BillingPage.jsx` with the 7-day Recharts `UsageChart.jsx` (and mention the safe fallback when unseeded), then flash the Dockerfiles and `docs/` reference set.

## Backup Checks
- If `GET /api/billing/usage` has no seeded rows locally, confirm the fallback chart renders cleanly without console crashes.
- If a subdomain fails to resolve, fall back to the OS hosts mapping documented in `docs/troubleshooting.md`.

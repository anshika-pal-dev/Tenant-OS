# TenantOS Troubleshooting Guide (Module M4)

## 1. Subdomains (`company-a.localhost`) Not Resolving
- Modern browsers resolve `*.localhost` to `127.0.0.1` automatically.
- If an older tool or browser fails, add entries to your OS hosts file:
  - `127.0.0.1 company-a.localhost`
  - `127.0.0.1 company-b.localhost`

## 2. `403 Forbidden` on Authenticated API Requests
- TenantOS checks that `jwt.tenantId` matches the request subdomain.
- If you switched from `company-a.localhost` to `company-b.localhost`, log out and log back in on the new subdomain so a fresh 1-hour JWT is issued for that tenant.

## 3. Billing Chart Shows Fallback Data
- `BillingPage.jsx` fetches 7-day usage metrics from `GET /api/billing/usage`.
- If the backend is offline or the tenant database is unseeded, it gracefully displays fallback data instead of crashing. Ensure MongoDB is running and tenant seed scripts have been executed.

## 4. Branding Colors Not Updating
- Confirm `GET /api/tenant/branding` returns `primaryColor` and `secondaryColor` with HTTP `200`.
- `BrandingThemeProvider` applies these directly to `--primary` and `--secondary` CSS variables on `:root`.

## 5. Docker / Port Conflicts
- Backend defaults to `PORT=5000`; Vite frontend defaults to `5173`.
- Verify `.env` values match `docs/env-reference.md` and check no other process is bound to those ports.

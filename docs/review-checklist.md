# TenantOS Mid & Final Review Checklist (M4)

## 1. Pre-Demo Setup (5 Minutes Before Review)
- [ ] Pull latest changes on `sreechaitanya` (`git status` clean).
- [ ] Verify backend (`PORT=5000`) and frontend (`npm run dev` on Vite) start cleanly.
- [ ] Confirm tenant subdomains (`company-a.localhost`, `company-b.localhost`) resolve properly.
- [ ] Keep `docs/architecture-viva.md` and `docs/api-reference.md` open for quick Q&A reference.

## 2. Live Demo Flow
1. **Tenant Isolation & Login:** Log in on `company-a.localhost` and show the 1-hour JWT scoped to `tenantId` & `subdomain`.
2. **Dynamic Branding:** Switch between tenants to show `BrandingThemeProvider` applying `--primary` / `--secondary` CSS variables from `GET /api/tenant/branding`.
3. **RBAC & Feature Flags:** Demonstrate `useCan(action, resource)` gating Viewer vs. Admin UI controls and toggling a flag live on `BrandingSettingsPage` (`PUT /api/flags/:key`).
4. **Billing & Usage Dashboard:** Open `BillingPage.jsx` to show the plan card, invoices section, and 7-day Recharts `UsageChart.jsx` (noting graceful fallback if `GET /api/billing/usage` is offline).
5. **Deployment & Testing:** Briefly highlight `backend/Dockerfile`, `frontend/Dockerfile`, `docs/deployment.md`, and `backend/tests/flags.test.js`.

## 3. Portal Checklist
- [ ] Week 1 & Week 2 write-ups submitted and locked.
- [ ] Week 3 & Week 4 write-ups pasted and saved.
- [ ] Daily GitHub commit streak maintained toward the 20 commit-day Final Review requirement.

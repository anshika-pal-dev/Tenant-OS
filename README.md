# TenantOS (Project 2)

> **Infotact Solutions Internship Program** | Team of 4 | Month 2 Cycle (5th to 4th)  
> **Repository:** https://github.com/anshika-pal-dev/Tenant-OS  
> **Team Name:** _TBD_  
> **Team Lead:** M1 — Anshika Pal

---

## Project Overview

**TenantOS** is a multi-tenant SaaS application built with wildcard subdomain routing, strict per-tenant database isolation, dynamic per-tenant branding, Role-Based Access Control (RBAC), feature flags, and Stripe metered billing.

### Core Capabilities

1. **Wildcard Subdomain Tenant Resolution (Week 1)**
   - Express subdomain parsing (`localhost`, `lvh.me`, production wildcard domain) and master DB tenant lookup.
   - Per-tenant JWT authentication carrying `userId`, `tenantId`, and `subdomain`.
   - Subdomain-aware React Router frontend.
2. **Data Segregation & Dynamic Theming (Week 2)**
   - Mongoose per-tenant connection pooling (`mongoose.createConnection` + idle cleanup) and tenant-scoped model registry.
   - Cross-tenant JWT rejection (`403`) and automated security audit.
   - Dynamic branding fetched per tenant and applied via CSS variables (`--primary`, `--secondary`) and `styled-components`.
3. **RBAC & Feature Flags (Week 3)**
   - Permission model (`resource:action` with wildcard expansion) and `authorize(action, resource)` middleware.
   - Role management (Admin, Manager, Viewer, custom roles), user invites, and per-tenant feature flag toggles.
   - Frontend `PermissionContext` and `useCan` hook.
4. **Stripe Metered Billing & Polish (Week 4)**
   - Per-tenant Stripe customer and metered subscription setup with webhook signature verification.
   - In-memory API usage tracking, daily aggregation, and scheduled `node-cron` Stripe usage sync.
   - Permission-guarded navigation, usage/billing dashboard, and production deployment.

---

## Tech Stack (Planned)

- **Backend:** Node.js, Express, MongoDB, Mongoose, JSON Web Tokens (JWT), bcrypt, Stripe SDK, `node-cron`, Nodemailer, Jest, Supertest
- **Frontend:** React, Vite, React Router (`react-router-dom`), `styled-components`, Axios, Recharts
- **Documentation:** Markdown specs in `docs/`

---

## Repository Structure

```text
Tenant-OS/
├── backend/
│   ├── config/          # Master DB & per-tenant Mongoose connection pool
│   ├── middleware/      # Tenant resolver, DB injector, JWT auth, RBAC, usage tracking
│   ├── models/          # Master schemas (Tenant, UsageLog) & tenant-scoped models
│   ├── routes/          # Auth, tenant, branding, roles, users, flags, billing routes
│   ├── services/        # Tenant cache, RBAC engine, Stripe client
│   ├── scripts/         # Seed scripts & security audit script
│   └── tests/           # Unit, isolation, security, RBAC & billing tests
├── frontend/
│   ├── src/components/   # App shell, navbar, sidebar, icons, LoginForm, ProtectedRoute
│   ├── src/context/      # TenantContext and AuthContext
│   ├── src/pages/        # Welcome, LoginPage, DashboardPage, NotFoundPage
│   ├── src/services/     # Axios API client (/api proxy + JWT header)
│   ├── src/utils/        # Login form validation
│   ├── src/App.jsx       # Client-side routes (/ , /login, /dashboard, *)
│   └── src/main.jsx      # React entry point
├── docs/                # DB schema, setup guide, API docs, audit & viva notes
├── .gitignore
└── README.md
```

---

## Team & Branching Strategy

| Member | Name | GitHub Branch | Role | Focus |
| --- | --- | --- | --- | --- |
| **M1 (Team Lead)** | **Anshika Pal** | `anshika-pal` | Backend lead, repo and merges | Repo setup, tenant middleware, pooling, RBAC engine, Stripe billing, merges |
| **M2** | **Yeshwanth** | `yeshwanth` | Backend and database | Master DB, tenant model registry, isolation tests, roles/invites, usage tracking |
| **M3** | **Naresh** | `naresh` | Frontend | Vite + Router scaffold, login UI, `ThemeContext`, roles/users UI, guarded nav |
| **M4** | **Sreechaitanya** | `sreechaitanya` | Full-stack, docs and demo | Env/local setup, JWT auth, branding API, feature flags, billing UI, docs & demo |

### Git Workflow Ground Rules

- Every member works **only on their assigned branch** (`anshika-pal`, `yeshwanth`, `naresh`, `sreechaitanya`) and pushes a meaningful commit every day.
- Team Lead (`M1`) merges all member branches into `main` weekly on **Days 7, 14, 21, and 28** (and performs mid-week merges when teammates depend on shared work).
- Pull `main` into your member branch after merges to stay in sync.

---

## Milestones & Progress

- [x] **Week 1 (Days 1–7):** Tenant Resolution & Wildcard UI
  - **M1 (Anshika Pal):** Repo/branch setup, Express `/ping` server, `getSubdomain` utility + tests, `tenantResolver` middleware (400/403/404 handling) + `supertest` tests, full Week 1 branch integration & merge into `main`.
  - **M2 (Yeshwanth):** Master DB schema (`docs/master-db-schema.md`), `config/masterDb.js`, `Tenant` model, `scripts/seedTenants.js`, `services/tenantService.js` (TTL cache) + tests, `GET /api/tenant/public` + tests, and `docs/api.md`.
  - **M3 (Naresh):** React + Vite scaffold, `AppShell`/`Navbar`/`Sidebar`, `TenantContext`, and `LoginPage` UI.
  - **M4 (Sreechaitanya):** Env examples, setup/subdomain docs, `User` schema + bcrypt helpers, JWT `/api/auth/login` + `/api/me`, `AuthContext`, `ProtectedRoute`.
- [x] **Week 2 (Days 8–14):** Data Segregation & Dynamic Theming (`mid-review` tag)
  - **M1 (Anshika Pal):** Per-tenant Mongoose connection manager (`config/tenantConnections.js`), `req.db` middleware (`middleware/tenantDb.js`), `maxPoolSize` & 30-min idle cleanup + graceful shutdown (`server.js`), cross-tenant JWT `403` block (`middleware/auth.js`), `scripts/securityAudit.js`, Week 2 merge & `mid-review` tag.
  - **M4 (Sreechaitanya):** Tenant `branding` sub-schema, `GET/PUT /api/tenant/branding`, `BrandingThemeProvider` (`styled-components`), `BrandingSettingsPage`, plus early Week 3/4 feature flags, `PermissionContext`, and billing UI/docs.
- [x] **Week 3 (Days 15–21):** RBAC & Role Management UI *(RBAC engine, route guards & M4 docs integrated on `main`; M2 Role/User/Invite APIs and M3 Roles/Users UI pending teammate follow-up)*
  - **M1 (Anshika Pal):** RBAC architecture spec (`docs/rbac-design.md`), 25-permission catalog & wildcard expansion helpers (`constants/permissions.js`), role-merging `can()`/`getUserPermissions()` service (`services/rbac.js`), `authorize(action, resource)` middleware (`middleware/authorize.js`), route guards on `PUT /api/tenant/branding` & `PUT /api/flags/:key`, RBAC matrix tests (`tests/rbacMatrix.test.js`), `GET /api/me/permissions` RBAC integration, dashboard CSS variable theme fix, and Week 3 merge into `main`.
  - **M4 (Sreechaitanya):** Reference docs & checklists (`docs/api-reference.md`, `docs/env-reference.md`, `docs/review-checklist.md`, `docs/viva-qa.md`, `docs/troubleshooting.md`, `docs/demo-script.md`, `docs/smoke-test.md`), building on merged flags API/UI and `PermissionContext`.
- [ ] **Week 4 (Days 22–28):** Stripe Billing & Polish (`v1.0` tag)

---

## Setup & Documentation

> Detailed environment setup, local subdomain instructions, architecture diagrams, and API examples will be added under [`docs/`](./docs/) and updated here as milestones are completed.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Vite 8 requires Node.js 20.19+ or 22.12+ ([Vite guide](https://vite.dev/guide/)).

Week 1 includes the Express backend (`/ping`, `getSubdomain`, `tenantResolver`, `masterDb`, `/api/auth/login`, `/api/me`) and React/Vite frontend (React Router routes `/`, `/login`, `/dashboard`, `*`, `AuthContext`, `ProtectedRoute`, `TenantContext`, and Vite `/api` proxy). Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env.local`. Run `npm run dev` in both `backend/` and `frontend/`, then open `http://company-a.lvh.me:5173`.

# TenantOS Smoke Test Log & Runbook (Module M4)

- **Last Updated:** 2027-01-02
- **Branch:** sreechaitanya
- **Remotes:** infotact (Tenant-OS-M4), origin (Tenant-OS)
- **Review Window:** Jan 5-10 (Final Review)

## Quick Verification Commands
    # 1. Backend tests (RBAC / feature flags)
    cd backend; npm test; cd ..

    # 2. Subdomain login & cross-tenant check (replace <TOKEN> with company-a JWT)
    curl.exe -s -H "Host: company-a.localhost" -H "Content-Type: application/json" -d "{\"email\":\"admin@company-a.test\",\"password\":\"changeme\"}" http://localhost:5000/api/auth/login
    curl.exe -i -s -H "Host: company-b.localhost" -H "Authorization: Bearer <TOKEN>" http://localhost:5000/api/me

    # 3. Branding & billing endpoints
    curl.exe -s -H "Host: company-a.localhost" http://localhost:5000/api/tenant/branding
    curl.exe -i -s -H "Host: company-a.localhost" -H "Authorization: Bearer <TOKEN>" http://localhost:5000/api/billing/usage

    # 4. Docker build check
    docker build -t tenantos-backend ./backend
    docker build -t tenantos-frontend ./frontend

## Results Matrix (Fill After Running)
| Check | Target | Expected Result | Actual Status |
| :--- | :--- | :--- | :--- |
| Auth & JWT | POST /api/auth/login | 1h JWT with userId, tenantId, subdomain | Pending local run |
| Cross-Tenant Guard | company-a token on company-b | 403 Forbidden | Pending local run |
| Dynamic Branding | GET /api/tenant/branding | Distinct colors, logo, app name | Pending local run |
| Flags & RBAC | backend/tests/flags.test.js | Tests pass; Viewer controls hidden | Pending local run |
| Billing Fallback | GET /api/billing/usage | Chart renders; safe fallback if unseeded | Pending local run |
| Containers | backend & frontend Dockerfiles | Clean image build | Pending local run |

## Pre-Review Sign-Off Notes
- Confirm branch sreechaitanya is merged or PR-ready with M1 on main.
- Capture two-subdomain branding screenshots and keep docs/viva-qa.md open during Q&A.
- Record any last-minute port, env, or seed-data caveats before presenting.

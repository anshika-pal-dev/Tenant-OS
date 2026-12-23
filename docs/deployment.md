# TenantOS Production Deployment Configuration (M4 - Day 26)

## Backend Environment Variables
- `PORT`: Server port (default: `5000`)
- `NODE_ENV`: `production`
- `MASTER_DB_URI`: MongoDB Atlas connection string for the master tenant registry
- `JWT_SECRET`: Strong random secret for signing tenant-scoped JWTs
- `BASE_DOMAIN`: Root domain for wildcard subdomain extraction (e.g., `tenantos.example.com`)
- `CORS_ORIGIN`: Allowed frontend origins (wildcard subdomain pattern or explicit demo URLs)
- `STRIPE_SECRET_KEY`: Stripe live/test secret key
- `STRIPE_WEBHOOK_SECRET`: Stripe webhook signing secret

## Frontend Environment Variables
- `VITE_API_BASE_URL`: Public URL of the deployed Express backend

## Container Build Commands
- Backend: `docker build -t tenantos-backend ./backend`
- Frontend: `docker build -t tenantos-frontend ./frontend`

## Local Demo Fallback
If wildcard DNS (`*.domain.com`) is unavailable on the hosting provider, run both subdomains locally using `*.1vh.me` or `/etc/hosts` entries pointing to `127.0.0.1` (`company-a.localhost`, `company-b.localhost`).

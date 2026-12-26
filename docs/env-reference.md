# TenantOS Environment Variables Reference (M4)

Use this checklist when configuring local development, Docker containers, or staging/production deployments. **Never commit real `.env` files to Git.**

## 1. Backend (`backend/.env`)
| Variable | Required | Example / Default | Purpose |
| :--- | :---: | :--- | :--- |
| `PORT` | No | `5000` | Port the Express server listens on. |
| `MONGO_URI` | Yes | `mongodb+srv://<user>:<pass>@cluster.mongodb.net/` | Base MongoDB connection URI used for tenant DB pooling. |
| `JWT_SECRET` | Yes | `<strong-random-string>` | Secret used to sign and verify 1-hour tenant-scoped JWTs. |
| `CORS_ORIGIN` | No | `http://company-a.localhost:5173` | Allowed frontend origin(s) for cross-subdomain requests. |
| `NODE_ENV` | No | `development` / `production` | Controls error verbosity and logging behavior. |

## 2. Frontend (`frontend/.env`)
| Variable | Required | Example / Default | Purpose |
| :--- | :---: | :--- | :--- |
| `VITE_API_BASE_URL` | Yes | `http://localhost:5000/api` | Base URL for backend API requests from Axios/Fetch. |

## 3. Related Docs
- Deployment: `docs/deployment.md`
- API Reference: `docs/api-reference.md`
- Smoke Tests: `docs/smoke-test.md`

# TenantOS Setup Guide

## Prerequisites
- Node.js (`v20.19+` or `v22.12+` recommended for Vite 8) and npm
- MongoDB (local instance or Atlas cluster)
- Git

## Environment Variables
Create a `.env` file in `backend/` from `backend/.env.example` and in `frontend/` from `frontend/.env.example`:

### Backend (`backend/.env`)
- `PORT`: Port for the backend Express server (default: `5000`)
- `MASTER_DB_URI`: MongoDB connection string for the master tenant database
- `JWT_SECRET`: Secret key used to sign authentication JSON Web Tokens
- `BASE_DOMAIN`: Base domain used for subdomain resolution (e.g., `localhost` or `lvh.me`)

### Frontend (`frontend/.env`)
- `VITE_API_BASE_URL`: Backend API base URL (default: `/api` via Vite dev proxy so subdomain `Host` headers are preserved)
- `VITE_API_PROXY_TARGET`: Backend proxy target in local dev (default: `http://127.0.0.1:5000`)
- `VITE_ROOT_DOMAIN`: Wildcard root domain for local subdomain testing (default: `lvh.me`)
- `VITE_BASE_DOMAIN`: Fallback base domain variable (e.g., `localhost`)

## Local Setup Steps
1. Clone the repository and switch to your assigned branch (`anshika-pal`, `yeshwanth`, `naresh`, or `sreechaitanya`).
2. Install backend dependencies in `backend/` (`npm install`) and copy `.env.example` to `.env`.
3. Install frontend dependencies in `frontend/` (`npm install`) and copy `.env.example` to `.env`.
4. Start the backend (`npm run dev` in `backend/`) and frontend (`npm run dev` in `frontend/`) servers and verify connectivity.

# Viva Notes — M4 (Auth & Branding)

## JWT & Authentication Flow
- Subdomain/tenant context is resolved before protected routes run.
- `POST /api/auth/login` verifies credentials and issues a 1-hour JWT containing `userId`, `tenantId`, and `subdomain`.
- Auth middleware verifies the token and attaches `req.user` (and rejects cross-tenant mismatches).

## Branding Schema & API
- `Tenant` stores branding fields (`appName`, `logoUrl`, `primaryColor`, `secondaryColor`).
- `GET /api/tenant/branding` returns the active tenant branding.
- `PUT /api/tenant/branding` updates branding with hex color and URL validation.

## Theme Wiring & Build Fix
- Branding flows from DB -> API -> Theme/Context -> CSS variables & `styled-components` (`App.jsx`, `LoginPage.jsx`, `Navbar.jsx`, `Sidebar.jsx`, `BrandingSettings.jsx`).
- Renamed `frontend/src/theme/brandingTheme.js` to `brandingTheme.jsx` so Vite/Rolldown transforms JSX cleanly.

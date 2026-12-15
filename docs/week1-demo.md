# M4 — Week 1 End-to-End Test Notes

- **Branch:** `sreechaitanya`
- **Scope:** Auth schema, password hashing, JWT login (`POST /api/auth/login`), JWT verification middleware (`middleware/auth.js`), protected `GET /me` route, login form validation (`LoginForm.jsx` + `loginValidation.js`), and `AuthContext` + `ProtectedRoute`.

## Subdomain Test Matrix

| Subdomain | Example Host | Auth / Tenant Behavior | Protected Route & Token Check |
| :--- | :--- | :--- | :--- |
| Tenant A (`company-a`) | `company-a.localhost` | `POST /api/auth/login` resolves `company-a` subdomain / `tenantId`, validates email & password, and signs a 1-hour JWT containing `userId`, `tenantId`, and `subdomain`. | `GET /me` with `Authorization: Bearer <token>` returns `200` with `req.user`; `ProtectedRoute` allows access when `AuthContext` has token + user and redirects to `/login` when logged out. |
| Tenant B (`company-b`) | `company-b.localhost` | `POST /api/auth/login` resolves `company-b` subdomain / `tenantId` independently without leaking Tenant A credentials or session state. | `GET /me` without a token or with an invalid/expired token returns `401`; logging out clears stored token and user state from `AuthContext` and `localStorage`. |

## End-to-End Verification Checklist

1. **Form Validation (`loginValidation.js` & `LoginForm.jsx`):**
   - Empty email and password block submission and surface required-field errors.
   - Invalid email format (for example `bad`) blocks submission and displays an email format error.
   - Valid email and non-empty password normalize email casing and pass values to `onSubmit`.
2. **Login & JWT Issuance (`POST /api/auth/login`):**
   - Missing credentials return `400`.
   - Unknown user or wrong password returns `401`.
   - Valid credentials return `200` with a 1-hour JWT (`userId`, `tenantId`, `subdomain`) and user metadata.
3. **JWT Middleware & `/me` (`middleware/auth.js`):**
   - Missing/malformed `Authorization` header or expired/invalid JWT returns `401`.
   - Valid `Bearer <token>` attaches `{ userId, tenantId, subdomain }` to `req.user` and returns `200`.
4. **Session Context & Route Guard (`AuthContext.jsx` & `ProtectedRoute.jsx`):**
   - `login({ token, user })` stores session state and persists to `localStorage`; `logout()` clears both state and storage.
   - Unauthenticated visits to protected views redirect to `/login` while preserving `state.from`.

## Week 1 Tracking Verification
- Verified multi-tenant login, JWT middleware, and protected routes on branch sreechaitanya (Dec 10).

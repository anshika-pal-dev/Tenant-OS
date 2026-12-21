# TenantOS API Reference (Week 1)

All tenant-scoped API routes resolve the tenant from the incoming `Host` header (for example, `company-a.localhost:5000` or `company-b.lvh.me:5173`).

> **Seed sample data first:** Configure `backend/.env` with `MASTER_DB_URI`, then run `npm run seed` inside `backend/` to insert `company-a`, `company-b`, and their sample users (`admin@company-a.com`, `admin@company-b.com`, default password `Password@123`).

---

## 1. Health Check

`GET /ping`

Public route used to verify the Express server is running (no tenant subdomain required).

**Request:**

```http
GET /ping HTTP/1.1
Host: localhost:5000
```

**Response (`200 OK`):**

```json
{
  "status": "ok",
  "message": "pong",
  "service": "tenantos-backend",
  "timestamp": "2026-12-21T15:30:00.000Z"
}
```

---

## 2. Public Tenant Info (Login Page)

`GET /api/tenant/public`

Returns only the current tenant's `name` and `subdomain` so the frontend login page can display the company name. Internal fields such as `connectionString`, `dbName`, and `_id` are never returned.

**Request:**

```http
GET /api/tenant/public HTTP/1.1
Host: company-a.localhost:5000
```

**Response (`200 OK`):**

```json
{
  "name": "Company A",
  "subdomain": "company-a"
}
```

**Common Error Responses:**

- `404 Not Found` (unknown subdomain):
  ```json
  {
    "error": "Tenant not found",
    "code": "TENANT_NOT_FOUND",
    "subdomain": "unknown-co",
    "message": "No tenant registered for subdomain \"unknown-co\""
  }
  ```
- `404 Not Found` (bare host such as `localhost` or `www.localhost`):
  ```json
  {
    "error": "Tenant not found",
    "code": "TENANT_SUBDOMAIN_MISSING",
    "message": "Subdomain could not be resolved from request host"
  }
  ```
- `403 Forbidden` (inactive or suspended tenant):
  ```json
  {
    "error": "Tenant inactive",
    "code": "TENANT_INACTIVE",
    "status": "inactive",
    "message": "Tenant \"inactive-co\" is inactive and cannot accept requests"
  }
  ```

---

## 3. Login

`POST /api/auth/login`

Authenticates a user within the resolved tenant and returns a 1-hour JWT containing `userId`, `tenantId`, and `subdomain`.

**Request:**

```http
POST /api/auth/login HTTP/1.1
Host: company-a.localhost:5000
Content-Type: application/json

{
  "email": "admin@company-a.com",
  "password": "Password@123"
}
```

**Response (`200 OK`):**

```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "expiresIn": "1h",
  "user": {
    "id": "65f000000000000000000010",
    "email": "admin@company-a.com",
    "tenantId": "65f000000000000000000001",
    "subdomain": "company-a",
    "roleIds": []
  }
}
```

**Error Responses:**

- `400 Bad Request` (missing email or password):
  ```json
  {
    "message": "Email and password are required"
  }
  ```
- `401 Unauthorized` (wrong email or password):
  ```json
  {
    "message": "Invalid credentials"
  }
  ```

---

## 4. Current Authenticated User

`GET /api/auth/me` (alias: `GET /api/me`)

Protected route requiring a valid `Authorization: Bearer <token>` header.

**Request:**

```http
GET /api/me HTTP/1.1
Host: company-a.localhost:5000
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

**Response (`200 OK`):**

```json
{
  "user": {
    "userId": "65f000000000000000000010",
    "tenantId": "65f000000000000000000001",
    "subdomain": "company-a",
    "raw": {
      "userId": "65f000000000000000000010",
      "tenantId": "65f000000000000000000001",
      "subdomain": "company-a",
      "iat": 1797867000,
      "exp": 1797870600
    }
  }
}
```

**Error Responses:**

- `401 Unauthorized` (missing, malformed, invalid, or expired token):
  ```json
  {
    "message": "Authorization token missing or malformed"
  }
  ```
  or:
  ```json
  {
    "message": "Token has expired"
  }
  ```
  or:
  ```json
  {
    "message": "Invalid or malformed token"
  }
  ```

---

## Common Tenant Resolution Errors

Any tenant-scoped route returns one of these errors if tenant resolution fails:

- `400 Bad Request`: Missing `Host` header (`code: "MISSING_HOST_HEADER"`)
- `404 Not Found`: Missing subdomain (`code: "TENANT_SUBDOMAIN_MISSING"`) or unknown tenant (`code: "TENANT_NOT_FOUND"`)
- `403 Forbidden`: Tenant is inactive or suspended (`code: "TENANT_INACTIVE"`)

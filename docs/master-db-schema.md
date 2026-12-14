# Master Database Schema Design — TenantOS

## Overview

TenantOS uses a **database-per-tenant** multi-tenancy architecture on MongoDB. A central **Master Database** stores the registry of all tenants and maps each incoming subdomain to its isolated tenant database (`dbName` and `connectionString`).

When a request arrives (for example, `company-a.localhost` or `company-a.lvh.me`), the tenant resolver extracts the subdomain, looks up the corresponding `Tenant` document in the Master DB (via an in-memory TTL cache), and attaches the tenant metadata to `req.tenant`.

## `tenants` Collection Schema

| Field | Type | Required | Unique | Default | Description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto | Yes | Generated | Primary tenant identifier (`tenantId` stored in JWTs) |
| `name` | `String` | Yes | No | — | Display name of the tenant (e.g., `"Company A"`) |
| `subdomain` | `String` | Yes | Yes | — | Lowercase URL slug used to route requests (e.g., `"company-a"`) |
| `dbName` | `String` | Yes | Yes | — | Target MongoDB database name for the tenant (e.g., `"tenant_company_a"`) |
| `connectionString` | `String` | Yes | No | — | Full MongoDB URI pointing to the tenant's isolated database |
| `status` | `String` | Yes | No | `"active"` | Lifecycle state: `"active"`, `"inactive"`, or `"suspended"` |
| `createdAt` | `Date` | Yes | No | `Date.now` | Timestamp when the tenant record was created |

## Indexes

- **Primary unique index on `subdomain`:** `{ subdomain: 1 }, { unique: true }`
  - Guarantees no two tenants can claim the same subdomain.
  - Supports fast `O(log n)` lookups on every cache miss in `tenantService.js`.
- **Unique index on `dbName`:** `{ dbName: 1 }, { unique: true }`
  - Prevents accidental database collisions between two tenants.

## Validation Rules

- `subdomain`: trimmed, converted to lowercase, and restricted to lowercase alphanumeric characters and hyphens (`/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/`).
- `status`: restricted to enum `['active', 'inactive', 'suspended']`. Inactive or suspended tenants are rejected with HTTP `403` by the tenant resolver middleware.
- `connectionString`: never exposed in public API responses (such as `GET /api/tenant/public`).

## Sample Documents

```json
[
  {
    "name": "Company A",
    "subdomain": "company-a",
    "dbName": "tenant_company_a",
    "connectionString": "mongodb://127.0.0.1:27017/tenant_company_a",
    "status": "active",
    "createdAt": "2026-12-05T00:00:00.000Z"
  },
  {
    "name": "Company B",
    "subdomain": "company-b",
    "dbName": "tenant_company_b",
    "connectionString": "mongodb://127.0.0.1:27017/tenant_company_b",
    "status": "active",
    "createdAt": "2026-12-05T00:00:00.000Z"
  }
]
```

## Planned Extensions (Later Weeks)

- **Week 2:** `branding` sub-schema (`primaryColor`, `secondaryColor`, `logoUrl`, `appName`) added by M4.
- **Week 4:** `stripeCustomerId` added by M1 and `UsageLog` collection added to the Master DB by M2.

# TenantOS — RBAC Architecture Design

> **Author:** Anshika Pal (M1 — Team Lead)  
> **Scope:** Week 3 (Days 15–21) Role-Based Access Control (RBAC) across tenant-scoped backend APIs and frontend permission guards.

---

## 1. Overview & Goals

TenantOS enforces **tenant-scoped Role-Based Access Control (RBAC)** inside each tenant's isolated database (`req.db`). Every authenticated request passes through tenant resolution, DB injection, and JWT verification before permission enforcement:

```text
Request -> tenantResolver (req.tenant)
        -> tenantDb       (req.db)
        -> verifyAuth     (req.user + cross-tenant 403 check)
        -> authorize(action, resource) -> 403 Forbidden if denied
        -> Route Handler
```

Key design principles:
1. **Tenant isolation first:** Roles and user role assignments live inside each tenant's database (`req.db`), so custom roles created in Tenant A never exist in or affect Tenant B.
2. **Default-deny:** Any protected endpoint guarded by `authorize(action, resource)` denies access with HTTP `403` unless the user holds a matching permission (directly or via wildcard expansion).
3. **Backend enforcement + frontend UX sync:** `GET /api/me/permissions` exposes the user's effective expanded permissions and enabled feature flags to `PermissionContext` (`useCan`) for UI hiding, while the Express `authorize()` middleware remains the authoritative security boundary.

---

## 2. Core RBAC Model

### 2.1 Subjects
| Subject | Description | Representation |
| --- | --- | --- |
| **`user`** | An authenticated tenant member executing a request. | `req.user` (`userId`, `tenantId`, `subdomain`, `roleIds`) backed by the tenant DB `User` model. |
| **`role`** | A named collection of permissions assigned to one or more users within a tenant. | Tenant DB `Role` document (`name`, `permissions: string[]`, `isSystem: boolean`, `createdBy`). |

- A user can hold **one or more roles** (`roleIds[]`).
- Effective user permissions are the **union** of permissions across all assigned roles in the current tenant database.

### 2.2 Actions
| Action | Purpose | Typical HTTP Methods |
| --- | --- | --- |
| **`create`** | Create new entities or send invitations. | `POST` |
| **`read`** | View/list records, configurations, or usage summaries. | `GET` |
| **`update`** | Modify existing entities, assign roles, update branding, or toggle flags. | `PUT`, `PATCH` |
| **`delete`** | Remove records or custom roles (system roles are protected). | `DELETE` |
| **`manage`** | Full administrative control over a resource (grants all actions on that resource). | `GET`, `POST`, `PUT`, `PATCH`, `DELETE` |

### 2.3 Resources
| Resource | Domain Coverage | Primary Routes / Modules |
| --- | --- | --- |
| **`users`** | Team member directory, invitations, role assignments | `GET /api/users`, `POST /api/users/invite`, `PUT /api/users/:id/role` |
| **`roles`** | System and custom RBAC roles | `GET/POST/PUT/DELETE /api/roles` |
| **`billing`** | Stripe customer/subscriptions, API usage metrics | `POST /api/billing/subscribe`, `GET /api/billing/usage` |
| **`projects`** | Tenant workspace projects (tenant-isolated sample resource) | `/api/projects` |
| **`settings`** | Tenant branding and feature flag configuration | `PUT /api/tenant/branding`, `PUT /api/flags/:key` |

---

## 3. Permission Format & Wildcard Rules

### 3.1 Canonical Format
Every permission string uses lowercase **`resource:action`**:

```text
<resource>:<action>
```

Examples:
- `users:read`
- `users:create`
- `roles:delete`
- `billing:manage`
- `settings:update`

### 3.2 Complete Permission Catalog
Planned constants for `backend/constants/permissions.js` (Day 16):

| Resource | `create` | `read` | `update` | `delete` | `manage` |
| --- | --- | --- | --- | --- | --- |
| **`users`** | `users:create` | `users:read` | `users:update` | `users:delete` | `users:manage` |
| **`roles`** | `roles:create` | `roles:read` | `roles:update` | `roles:delete` | `roles:manage` |
| **`billing`** | `billing:create` | `billing:read` | `billing:update` | `billing:delete` | `billing:manage` |
| **`projects`** | `projects:create` | `projects:read` | `projects:update` | `projects:delete` | `projects:manage` |
| **`settings`** | `settings:create` | `settings:read` | `settings:update` | `settings:delete` | `settings:manage` |

### 3.3 Wildcard Expansion Rules
Wildcards keep role definitions concise while preserving deterministic permission checks:

1. **Global wildcard (`*` or `*:*`):** Expands to every valid `resource:action` string across all resources (`users`, `roles`, `billing`, `projects`, `settings`).
2. **Resource wildcard (`<resource>:*`, e.g., `billing:*`):** Expands to all five actions (`create`, `read`, `update`, `delete`, `manage`) for `<resource>`.
3. **`manage` action (`<resource>:manage`):** Grants administrative control over `<resource>`, satisfying any action (`create`, `read`, `update`, `delete`, `manage`) on that resource.
4. **Normalization:** All resource, action, and permission inputs are trimmed and lowercased before expansion or comparison; unknown or malformed permission tokens are ignored safely.

---

## 4. Default System Roles (`isSystem: true`)

Each tenant is seeded with three built-in system roles (cannot be deleted via `DELETE /api/roles/:id`):

| Role | `isSystem` | Assigned Permissions | Effective Access Summary |
| --- | --- | --- | --- |
| **`Admin`** | `true` | `['*']` | Full access to every resource and action (`users`, `roles`, `billing`, `projects`, `settings`). |
| **`Manager`** | `true` | `['users:read', 'users:create', 'users:update', 'roles:read', 'projects:*', 'settings:read', 'settings:update', 'billing:read']` | Can invite/manage users, view roles, manage all projects, view/update settings (branding & flags), and view billing usage; cannot create/edit/delete roles, delete users, or manage Stripe billing subscriptions. |
| **`Viewer`** | `true` | `['users:read', 'roles:read', 'projects:read', 'settings:read']` | Strictly read-only access to workspace views; cannot modify settings, manage roles/users, or access billing. |

---

## 5. Endpoint Authorization Matrix

| Endpoint | Required `(action, resource)` | `Admin` | `Manager` | `Viewer` |
| --- | --- | --- | --- | --- |
| `GET /api/roles` | `('read', 'roles')` | Allow | Allow | Allow |
| `POST /api/roles` | `('create', 'roles')` | Allow | Deny (403) | Deny (403) |
| `PUT /api/roles/:id` | `('update', 'roles')` | Allow | Deny (403) | Deny (403) |
| `DELETE /api/roles/:id` | `('delete', 'roles')` | Allow *(non-system)* | Deny (403) | Deny (403) |
| `GET /api/users` | `('read', 'users')` | Allow | Allow | Allow |
| `POST /api/users/invite` | `('create', 'users')` | Allow | Allow | Deny (403) |
| `PUT /api/users/:id/role` | `('update', 'users')` | Allow | Allow | Deny (403) |
| `PUT /api/tenant/branding` | `('update', 'settings')` | Allow | Allow | Deny (403) |
| `GET /api/flags` | Public / tenant-scoped read | Allow | Allow | Allow |
| `PUT /api/flags/:key` | `('update', 'settings')` | Allow | Allow | Deny (403) |
| `GET /api/billing/usage` | `('read', 'billing')` | Allow | Allow | Deny (403) |
| `POST /api/billing/subscribe` | `('manage', 'billing')` | Allow | Deny (403) | Deny (403) |
| `GET /api/me/permissions` | Authenticated (`verifyAuth`) | Returns expanded permissions & enabled flags | Returns expanded permissions & enabled flags | Returns expanded permissions & enabled flags |

---

## 6. Backend & Frontend Integration Contracts

### 6.1 `can(user, action, resource)` (`backend/services/rbac.js` — Day 17)
- Accepts the authenticated `req.user` (and active tenant DB connection `req.db` when roles need to be queried).
- Loads the user's `Role` documents from the tenant DB (using `roleIds`), merges all `permissions` arrays, expands wildcards (`*`, `resource:*`, `resource:manage`), and checks whether `${resource}:${action}` is granted.
- Returns `Promise<boolean>` (`false` for missing user/roles or invalid action/resource).

### 6.2 `authorize(action, resource)` Middleware (`backend/middleware/authorize.js` — Day 18)
- Runs **after** `verifyAuth`.
- Calls `can(req.user, action, resource, req.db)`.
- If allowed, calls `next()`.
- If denied, responds immediately with HTTP **`403`**:
  ```json
  {
    "error": "Forbidden",
    "code": "INSUFFICIENT_PERMISSIONS",
    "required": "roles:create",
    "message": "You do not have permission to perform roles:create"
  }
  ```

### 6.3 Frontend Permission Consumption (`PermissionContext` / `useCan`)
- On login / app boot, the frontend fetches `GET /api/me/permissions`, which resolves the user's expanded permissions (no raw unexpanded ambiguity for simple UI checks, while `useCan` also supports `resource:*` and `*` checks) along with enabled `FeatureFlag` keys.
- `GuardedNavLink` and route-level guards use `useCan('billing:read')`, `useCan('roles:read')`, etc. to hide restricted links and redirect unauthorized navigation to an Access Denied view.

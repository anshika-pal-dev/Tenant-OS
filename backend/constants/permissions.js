/**
 * Canonical RBAC resources, actions, permission strings, and wildcard expansion helpers.
 * Matches docs/rbac-design.md (Week 3, Day 16).
 */

const ACTIONS = Object.freeze({
  CREATE: 'create',
  READ: 'read',
  UPDATE: 'update',
  DELETE: 'delete',
  MANAGE: 'manage',
});

const RESOURCES = Object.freeze({
  USERS: 'users',
  ROLES: 'roles',
  BILLING: 'billing',
  PROJECTS: 'projects',
  SETTINGS: 'settings',
});

const WILDCARD_ALL = '*';
const ACTION_LIST = Object.freeze(Object.values(ACTIONS));
const RESOURCE_LIST = Object.freeze(Object.values(RESOURCES));

/**
 * Generates frozen resource -> { ACTION: 'resource:action' } map and flat list.
 */
function buildPermissionCatalog() {
  const catalog = {};
  const all = [];

  for (const [resourceKey, resource] of Object.entries(RESOURCES)) {
    const resourcePerms = {};
    for (const [actionKey, action] of Object.entries(ACTIONS)) {
      const code = `${resource}:${action}`;
      resourcePerms[actionKey] = code;
      all.push(code);
    }
    catalog[resourceKey] = Object.freeze(resourcePerms);
  }

  return {
    PERMISSIONS: Object.freeze(catalog),
    ALL_PERMISSIONS: Object.freeze(all),
  };
}

const { PERMISSIONS, ALL_PERMISSIONS } = buildPermissionCatalog();
const VALID_RESOURCE_SET = new Set(RESOURCE_LIST);
const VALID_ACTION_SET = new Set(ACTION_LIST);
const VALID_PERMISSION_SET = new Set(ALL_PERMISSIONS);

/**
 * Normalizes a string token by trimming whitespace and lowercasing.
 *
 * @param {unknown} value
 * @returns {string}
 */
function normalizeToken(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

/**
 * Checks whether a resource name belongs to RESOURCES.
 *
 * @param {unknown} resource
 * @returns {boolean}
 */
function isValidResource(resource) {
  return VALID_RESOURCE_SET.has(normalizeToken(resource));
}

/**
 * Checks whether an action name belongs to ACTIONS.
 *
 * @param {unknown} action
 * @returns {boolean}
 */
function isValidAction(action) {
  return VALID_ACTION_SET.has(normalizeToken(action));
}

/**
 * Checks whether a string is a valid canonical `<resource>:<action>` permission.
 *
 * @param {unknown} permission
 * @returns {boolean}
 */
function isValidPermission(permission) {
  return VALID_PERMISSION_SET.has(normalizeToken(permission));
}

/**
 * Builds a canonical `<resource>:<action>` permission string when both are valid.
 *
 * @param {string} resource
 * @param {string} action
 * @returns {string|null}
 */
function formatPermission(resource, action) {
  const normalizedResource = normalizeToken(resource);
  const normalizedAction = normalizeToken(action);
  if (!VALID_RESOURCE_SET.has(normalizedResource) || !VALID_ACTION_SET.has(normalizedAction)) {
    return null;
  }
  return `${normalizedResource}:${normalizedAction}`;
}

/**
 * Expands a single permission or wildcard expression into canonical `<resource>:<action>` strings.
 * Supports `*`, `*:*`, `<resource>:*`, `<resource>:manage`, `*:<action>`, and `*:manage`.
 * Unknown or malformed tokens return `[]`.
 *
 * @param {unknown} permission
 * @returns {string[]}
 */
function expandPermission(permission) {
  const token = normalizeToken(permission);
  if (!token) {
    return [];
  }

  if (token === WILDCARD_ALL || token === `${WILDCARD_ALL}:${WILDCARD_ALL}`) {
    return [...ALL_PERMISSIONS];
  }

  const parts = token.split(':');
  if (parts.length !== 2) {
    return [];
  }

  const [resource, action] = parts;

  if (resource === WILDCARD_ALL) {
    if (action === ACTIONS.MANAGE) {
      return [...ALL_PERMISSIONS];
    }
    if (!VALID_ACTION_SET.has(action)) {
      return [];
    }
    return RESOURCE_LIST.map((res) => `${res}:${action}`);
  }

  if (!VALID_RESOURCE_SET.has(resource)) {
    return [];
  }

  if (action === WILDCARD_ALL || action === ACTIONS.MANAGE) {
    return ACTION_LIST.map((act) => `${resource}:${act}`);
  }

  if (!VALID_ACTION_SET.has(action)) {
    return [];
  }

  return [`${resource}:${action}`];
}

/**
 * Expands a single permission or list/iterable of permissions into a deduplicated
 * array of canonical `<resource>:<action>` strings.
 *
 * @param {string|Iterable<string>|null|undefined} permissions
 * @returns {string[]}
 */
function expandPermissions(permissions) {
  if (!permissions) {
    return [];
  }

  const inputList =
    typeof permissions === 'string'
      ? [permissions]
      : typeof permissions[Symbol.iterator] === 'function'
        ? permissions
        : [];

  const expanded = new Set();
  for (const item of inputList) {
    for (const perm of expandPermission(item)) {
      expanded.add(perm);
    }
  }

  return Array.from(expanded);
}

/**
 * Checks whether granted permissions satisfy a target `(action, resource)` or `'resource:action'`.
 *
 * @param {string|Iterable<string>|null|undefined} grantedPermissions
 * @param {string} actionOrPermission - Either an action name (with `resource`) or `'resource:action'`
 * @param {string} [resource] - Resource name when passing `(action, resource)`
 * @returns {boolean}
 */
function hasPermission(grantedPermissions, actionOrPermission, resource) {
  let target = null;

  if (resource !== undefined) {
    target = formatPermission(resource, actionOrPermission);
  } else {
    const normalized = normalizeToken(actionOrPermission);
    target = VALID_PERMISSION_SET.has(normalized) ? normalized : null;
  }

  if (!target) {
    return false;
  }

  const expanded = expandPermissions(grantedPermissions);
  return expanded.includes(target);
}

module.exports = {
  ACTIONS,
  RESOURCES,
  ACTION_LIST,
  RESOURCE_LIST,
  WILDCARD_ALL,
  PERMISSIONS,
  ALL_PERMISSIONS,
  normalizeToken,
  isValidResource,
  isValidAction,
  isValidPermission,
  formatPermission,
  expandPermission,
  expandPermissions,
  hasPermission,
};

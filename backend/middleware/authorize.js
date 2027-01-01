const { formatPermission, normalizeToken } = require('../constants/permissions');
const { can } = require('../services/rbac');

/**
 * Parses `authorize(action, resource, options)` or shorthand `authorize('resource:action', options)`.
 *
 * @param {string} actionOrPermission
 * @param {string|object} [resourceOrOptions]
 * @param {object} [maybeOptions]
 * @returns {{ action: string, resource: string, required: string, valid: boolean, options: object }}
 */
function parseAuthorizeArgs(actionOrPermission, resourceOrOptions, maybeOptions) {
  let rawAction = actionOrPermission;
  let rawResource = resourceOrOptions;
  let options = maybeOptions;

  if (
    typeof actionOrPermission === 'string' &&
    actionOrPermission.includes(':') &&
    (!resourceOrOptions || typeof resourceOrOptions === 'object')
  ) {
    const [parsedResource = '', parsedAction = ''] = actionOrPermission.split(':');
    rawResource = parsedResource;
    rawAction = parsedAction;
    options = resourceOrOptions;
  }

  const action = normalizeToken(rawAction);
  const resource = normalizeToken(rawResource);
  const formatted = formatPermission(resource, action);

  return {
    action,
    resource,
    required: formatted || `${resource || 'unknown'}:${action || 'unknown'}`,
    valid: Boolean(formatted),
    options: options && typeof options === 'object' ? options : {},
  };
}

/**
 * Builds the context argument forwarded to `can(user, action, resource, dbOrOptions)`.
 *
 * @param {import('express').Request} req
 * @param {object} options
 * @returns {import('mongoose').Connection|object|undefined}
 */
function buildRbacContext(req, options) {
  const { roleModel, userModel, loadRoles, rbacOptions } = options;
  if (roleModel || userModel || loadRoles || rbacOptions) {
    return {
      db: req.db,
      ...(rbacOptions || {}),
      ...(roleModel ? { roleModel } : {}),
      ...(userModel ? { userModel } : {}),
      ...(loadRoles ? { loadRoles } : {}),
    };
  }
  return req.db;
}

/**
 * Express middleware factory enforcing RBAC `(action, resource)` permissions via `services/rbac.js`.
 * Must run after `verifyAuth` (returns `401` if unauthenticated, `403` JSON if forbidden).
 *
 * @param {string} actionOrPermission - Action name (`'create'`, `'read'`, `'update'`, `'delete'`, `'manage'`) or `'resource:action'`
 * @param {string|object} [resourceOrOptions] - Resource name (`'users'`, `'roles'`, `'billing'`, `'projects'`, `'settings'`) or options
 * @param {object} [maybeOptions] - Optional dependency overrides (`can`, `roleModel`, `userModel`, `loadRoles`, `rbacOptions`)
 * @returns {import('express').RequestHandler}
 */
function authorize(actionOrPermission, resourceOrOptions, maybeOptions) {
  const { action, resource, required, valid, options } = parseAuthorizeArgs(
    actionOrPermission,
    resourceOrOptions,
    maybeOptions
  );
  const canFn = typeof options.can === 'function' ? options.can : can;

  return async function authorizeMiddleware(req, res, next) {
    try {
      if (!req.user || typeof req.user !== 'object') {
        return res.status(401).json({
          error: 'Unauthorized',
          code: 'UNAUTHENTICATED',
          message: 'Authentication required',
        });
      }

      if (!valid) {
        return res.status(403).json({
          error: 'Forbidden',
          code: 'INSUFFICIENT_PERMISSIONS',
          required,
          message: `You do not have permission to perform ${required}`,
        });
      }

      const rbacContext = buildRbacContext(req, options);
      const allowed = Boolean(await canFn(req.user, action, resource, rbacContext));

      if (!allowed) {
        return res.status(403).json({
          error: 'Forbidden',
          code: 'INSUFFICIENT_PERMISSIONS',
          required,
          message: `You do not have permission to perform ${required}`,
        });
      }

      return next();
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = authorize;
module.exports.authorize = authorize;
module.exports.parseAuthorizeArgs = parseAuthorizeArgs;

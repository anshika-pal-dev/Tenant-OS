const { getTenantConnection } = require('../config/tenantConnections');

/**
 * Checks whether a Mongoose connection instance is usable (open or connecting/mocked).
 *
 * @param {import('mongoose').Connection|undefined|null} conn
 * @returns {boolean}
 */
function isUsableConnection(conn) {
  return Boolean(conn && conn.readyState !== 0 && conn.readyState !== 3);
}

/**
 * Creates an Express middleware that runs after tenantResolver and injects the
 * tenant's cached Mongoose connection onto req.db.
 *
 * @param {object} [options]
 * @param {(tenant: object) => Promise<import('mongoose').Connection>} [options.getConnection]
 * @returns {import('express').RequestHandler}
 */
function createTenantDbMiddleware(options = {}) {
  const { getConnection = getTenantConnection } = options;

  return async function tenantDbMiddleware(req, res, next) {
    try {
      if (!req.tenant) {
        return res.status(500).json({
          error: 'Tenant context missing',
          code: 'TENANT_CONTEXT_MISSING',
          message: 'tenantResolver must run before tenantDb middleware',
        });
      }

      // Reuse an already-attached open connection if present on the request
      if (isUsableConnection(req.db)) {
        return next();
      }

      // getTenantConnection reuses open connections cached in the tenantConnections Map
      const connection = await getConnection(req.tenant);
      req.db = connection;
      return next();
    } catch (error) {
      if (error && !error.status) {
        error.status = 503;
      }
      return next(error);
    }
  };
}

const tenantDb = createTenantDbMiddleware();

module.exports = tenantDb;
module.exports.tenantDb = tenantDb;
module.exports.createTenantDbMiddleware = createTenantDbMiddleware;
module.exports.isUsableConnection = isUsableConnection;

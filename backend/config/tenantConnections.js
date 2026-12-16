const mongoose = require('mongoose');

/**
 * Per-tenant Mongoose connection cache.
 *
 * Maps a normalized tenant subdomain (e.g., "company-a") to its dedicated
 * Mongoose Connection instance so each tenant database maintains an isolated
 * connection pool without calling mongoose.createConnection() on every request.
 *
 * Lifecycle plan (Week 2):
 * - Day 8: Connection Map & manager skeleton (this file)
 * - Day 9: Create connections via mongoose.createConnection() using tenant DB info + event logs
 * - Day 10: Inject req.db in middleware after tenantResolver, reusing open connections
 * - Day 11: Configure maxPoolSize, evict idle connections after 30 minutes, and close on shutdown
 *
 * @type {Map<string, import('mongoose').Connection>}
 */
const tenantConnections = new Map();

/**
 * Default connection pool and idle eviction configuration (used in Day 11).
 */
const POOL_CONFIG = {
  maxPoolSize: 10,
  idleTimeoutMs: 30 * 60 * 1000, // 30 minutes
};

/**
 * Resolves the target MongoDB connection URI for a tenant.
 * Prefers an explicit tenant.connectionString when present, or builds one from
 * MASTER_DB_URI and tenant.dbName.
 *
 * @param {object} tenant
 * @param {string} tenant.subdomain
 * @param {string} [tenant.dbName]
 * @param {string} [tenant.connectionString]
 * @returns {string}
 */
function resolveTenantUri(tenant) {
  // TODO(Day 9): Resolve tenant.connectionString or derive URI using tenant.dbName
  if (tenant && typeof tenant.connectionString === 'string' && tenant.connectionString.trim()) {
    return tenant.connectionString.trim();
  }
  return '';
}

/**
 * Returns the cached Mongoose connection for a tenant, or creates and caches a new
 * per-tenant connection when none is currently open.
 *
 * @param {object} tenant - Resolved tenant document from Master DB (req.tenant)
 * @param {string} tenant.subdomain - Unique tenant subdomain key
 * @param {string} [tenant.dbName] - Tenant-specific database name
 * @param {string} [tenant.connectionString] - Tenant-specific MongoDB connection string
 * @returns {Promise<import('mongoose').Connection>}
 */
async function getTenantConnection(tenant) {
  if (!tenant || typeof tenant.subdomain !== 'string' || !tenant.subdomain.trim()) {
    throw new Error('Valid tenant object with a subdomain is required');
  }

  const subdomain = tenant.subdomain.trim().toLowerCase();

  // Reuse cached connection if already stored in the Map
  if (tenantConnections.has(subdomain)) {
    const existingConnection = tenantConnections.get(subdomain);
    // TODO(Day 10/11): Verify connection.readyState === 1 and refresh last-used timestamp
    return existingConnection;
  }

  // TODO(Day 9):
  // 1. Resolve the tenant DB URI / dbName (resolveTenantUri)
  // 2. Open an isolated connection via mongoose.createConnection(uri, options)
  // 3. Attach 'connected', 'error', and 'disconnected' event listeners for logging
  // 4. Wait for connection readiness, store in tenantConnections.set(subdomain, conn), and return it
  void mongoose;
  void POOL_CONFIG;
  void resolveTenantUri;

  throw new Error(`getTenantConnection not yet implemented for subdomain "${subdomain}"`);
}

/**
 * Checks whether a connection entry is currently cached for a given subdomain.
 *
 * @param {string} subdomain
 * @returns {boolean}
 */
function hasTenantConnection(subdomain) {
  if (typeof subdomain !== 'string' || !subdomain.trim()) {
    return false;
  }
  return tenantConnections.has(subdomain.trim().toLowerCase());
}

/**
 * Closes all cached per-tenant Mongoose connections and clears the connection Map.
 * Intended for graceful server shutdown (Day 11).
 *
 * @returns {Promise<void>}
 */
async function closeAllTenantConnections() {
  // TODO(Day 11): Iterate over tenantConnections, await conn.close(), and clear timers/Map
  tenantConnections.clear();
}

module.exports = {
  tenantConnections,
  POOL_CONFIG,
  resolveTenantUri,
  getTenantConnection,
  hasTenantConnection,
  closeAllTenantConnections,
};

const mongoose = require('mongoose');

/**
 * Per-tenant Mongoose connection cache.
 * Maps a normalized tenant subdomain (e.g., "company-a") to its dedicated
 * Mongoose Connection instance so each tenant database stays isolated.
 *
 * @type {Map<string, import('mongoose').Connection>}
 */
const tenantConnections = new Map();

/**
 * In-flight connection promises keyed by normalized subdomain so concurrent
 * requests for the same tenant share a single createConnection attempt.
 *
 * @type {Map<string, Promise<import('mongoose').Connection>>}
 */
const pendingConnections = new Map();

/**
 * Default connection pool and idle eviction configuration (enforced in Day 11).
 */
const POOL_CONFIG = {
  maxPoolSize: 10,
  idleTimeoutMs: 30 * 60 * 1000, // 30 minutes
  serverSelectionTimeoutMS: 5000,
};

/**
 * Replaces the database path segment in a MongoDB URI while preserving
 * credentials, replica-set hosts, and query parameters.
 *
 * @param {string} baseUri
 * @param {string} dbName
 * @returns {string}
 */
function replaceUriDbName(baseUri, dbName) {
  const trimmed = String(baseUri || '').trim();
  if (!trimmed) {
    return `mongodb://127.0.0.1:27017/${encodeURIComponent(dbName)}`;
  }

  const match = trimmed.match(/^([a-z+.-]+:\/\/[^/?]+)(?:\/([^?]*))?(\?.*)?$/i);
  if (!match) {
    return trimmed;
  }

  const [, origin, , query = ''] = match;
  return `${origin}/${encodeURIComponent(dbName)}${query}`;
}

/**
 * Resolves the target MongoDB connection URI for a tenant.
 * Uses tenant.connectionString when supplied, otherwise derives a tenant-scoped URI
 * from TENANT_DB_BASE_URI / MASTER_DB_URI and tenant.dbName.
 *
 * @param {object} tenant
 * @param {string} tenant.subdomain
 * @param {string} [tenant.dbName]
 * @param {string} [tenant.connectionString]
 * @returns {string}
 */
function resolveTenantUri(tenant) {
  if (!tenant || typeof tenant !== 'object') {
    return '';
  }

  if (typeof tenant.connectionString === 'string' && tenant.connectionString.trim()) {
    return tenant.connectionString.trim();
  }

  if (typeof tenant.dbName === 'string' && tenant.dbName.trim()) {
    const baseUri = process.env.TENANT_DB_BASE_URI || process.env.MASTER_DB_URI || '';
    return replaceUriDbName(baseUri, tenant.dbName.trim());
  }

  return '';
}

/**
 * Waits until a Mongoose connection finishes opening (or rejects on error).
 *
 * @param {import('mongoose').Connection} conn
 * @returns {Promise<import('mongoose').Connection>}
 */
async function waitForConnectionReady(conn) {
  if (conn.readyState === 1) {
    return conn;
  }

  if (typeof conn.asPromise === 'function') {
    await conn.asPromise();
    return conn;
  }

  return new Promise((resolve, reject) => {
    const onConnected = () => {
      conn.removeListener('error', onError);
      resolve(conn);
    };
    const onError = (err) => {
      conn.removeListener('connected', onConnected);
      reject(err);
    };
    conn.once('connected', onConnected);
    conn.once('error', onError);
  });
}

/**
 * Returns the cached Mongoose connection for a tenant, or creates and caches a new
 * per-tenant connection via mongoose.createConnection using the tenant's DB name.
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

  if (tenantConnections.has(subdomain)) {
    const existingConnection = tenantConnections.get(subdomain);
    // Reuse open (or connecting/mocked) connection; drop stale closed entries
    if (
      existingConnection &&
      existingConnection.readyState !== 0 &&
      existingConnection.readyState !== 3
    ) {
      return existingConnection;
    }
    tenantConnections.delete(subdomain);
  }

  if (pendingConnections.has(subdomain)) {
    return pendingConnections.get(subdomain);
  }

  const uri = resolveTenantUri(tenant);
  const dbName =
    typeof tenant.dbName === 'string' && tenant.dbName.trim()
      ? tenant.dbName.trim()
      : undefined;

  if (!uri) {
    throw new Error(`Missing connectionString or dbName for tenant "${subdomain}"`);
  }

  const dbLabel = dbName || subdomain;

  const connectPromise = (async () => {
    const options = {
      serverSelectionTimeoutMS: POOL_CONFIG.serverSelectionTimeoutMS,
      ...(dbName ? { dbName } : {}),
    };

    const conn = mongoose.createConnection(uri, options);

    if (typeof conn.on === 'function') {
      conn.on('connected', () => {
        console.log(`[TenantDB:${subdomain}] Connected to database "${dbLabel}"`);
      });

      conn.on('error', (err) => {
        console.error(
          `[TenantDB:${subdomain}] Connection error for "${dbLabel}":`,
          err?.message || err
        );
      });

      conn.on('disconnected', () => {
        console.warn(`[TenantDB:${subdomain}] Disconnected from database "${dbLabel}"`);
      });

      conn.on('close', () => {
        if (tenantConnections.get(subdomain) === conn) {
          tenantConnections.delete(subdomain);
        }
      });
    }

    try {
      await waitForConnectionReady(conn);
      tenantConnections.set(subdomain, conn);
      return conn;
    } catch (error) {
      tenantConnections.delete(subdomain);
      if (typeof conn.close === 'function') {
        await conn.close().catch(() => {});
      }
      throw error;
    } finally {
      pendingConnections.delete(subdomain);
    }
  })();

  pendingConnections.set(subdomain, connectPromise);
  return connectPromise;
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
 *
 * @returns {Promise<void>}
 */
async function closeAllTenantConnections() {
  const entries = Array.from(tenantConnections.values());
  tenantConnections.clear();
  pendingConnections.clear();

  await Promise.all(
    entries.map((conn) =>
      conn && typeof conn.close === 'function' ? conn.close().catch(() => {}) : Promise.resolve()
    )
  );
}

module.exports = {
  tenantConnections,
  pendingConnections,
  POOL_CONFIG,
  replaceUriDbName,
  resolveTenantUri,
  getTenantConnection,
  hasTenantConnection,
  closeAllTenantConnections,
};

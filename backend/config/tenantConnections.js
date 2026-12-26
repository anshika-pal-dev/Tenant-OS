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
 * Last-used timestamp (epoch ms) keyed by normalized subdomain for idle eviction.
 *
 * @type {Map<string, number>}
 */
const connectionLastUsed = new Map();

/**
 * In-flight connection promises keyed by normalized subdomain so concurrent
 * requests for the same tenant share a single createConnection attempt.
 *
 * @type {Map<string, Promise<import('mongoose').Connection>>}
 */
const pendingConnections = new Map();

const DEFAULT_MAX_POOL_SIZE = 10;
const DEFAULT_IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
const DEFAULT_CLEANUP_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
const DEFAULT_SERVER_SELECTION_TIMEOUT_MS = 5000;

/**
 * Parses a positive integer env override with a safe default fallback.
 *
 * @param {string|undefined} rawValue
 * @param {number} fallback
 * @returns {number}
 */
function parsePositiveInt(rawValue, fallback) {
  const parsed = Number(rawValue);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Returns active connection pool and idle eviction settings (respecting env overrides).
 *
 * @returns {{ maxPoolSize: number, idleTimeoutMs: number, cleanupIntervalMs: number, serverSelectionTimeoutMS: number }}
 */
function getPoolConfig() {
  return {
    maxPoolSize: parsePositiveInt(process.env.TENANT_DB_MAX_POOL_SIZE, DEFAULT_MAX_POOL_SIZE),
    idleTimeoutMs: parsePositiveInt(
      process.env.TENANT_DB_IDLE_TIMEOUT_MS,
      DEFAULT_IDLE_TIMEOUT_MS
    ),
    cleanupIntervalMs: parsePositiveInt(
      process.env.TENANT_DB_CLEANUP_INTERVAL_MS,
      DEFAULT_CLEANUP_INTERVAL_MS
    ),
    serverSelectionTimeoutMS: DEFAULT_SERVER_SELECTION_TIMEOUT_MS,
  };
}

/**
 * Default connection pool and idle eviction configuration.
 */
const POOL_CONFIG = {
  maxPoolSize: DEFAULT_MAX_POOL_SIZE,
  idleTimeoutMs: DEFAULT_IDLE_TIMEOUT_MS,
  cleanupIntervalMs: DEFAULT_CLEANUP_INTERVAL_MS,
  serverSelectionTimeoutMS: DEFAULT_SERVER_SELECTION_TIMEOUT_MS,
};

let idleCleanupTimer = null;

/**
 * Updates the last-used timestamp for a cached tenant connection.
 *
 * @param {string} subdomain
 * @param {number} [timestamp=Date.now()]
 */
function touchTenantConnection(subdomain, timestamp = Date.now()) {
  if (typeof subdomain === 'string' && subdomain.trim()) {
    connectionLastUsed.set(subdomain.trim().toLowerCase(), timestamp);
  }
}

/**
 * Starts the background interval that closes tenant connections idle for >= idleTimeoutMs.
 * Uses unref() so the timer never blocks process or test exit.
 *
 * @param {number} [intervalMs]
 * @param {number} [idleTimeoutMs]
 * @returns {NodeJS.Timeout}
 */
function startIdleConnectionCleanup(intervalMs, idleTimeoutMs) {
  if (idleCleanupTimer) {
    return idleCleanupTimer;
  }

  const config = getPoolConfig();
  const resolvedInterval = intervalMs ?? config.cleanupIntervalMs;

  idleCleanupTimer = setInterval(() => {
    closeIdleTenantConnections(idleTimeoutMs).catch((err) => {
      console.error('[TenantDB] Idle connection cleanup failed:', err?.message || err);
    });
  }, resolvedInterval);

  if (typeof idleCleanupTimer.unref === 'function') {
    idleCleanupTimer.unref();
  }

  return idleCleanupTimer;
}

/**
 * Stops the background idle connection cleanup interval if active.
 */
function stopIdleConnectionCleanup() {
  if (idleCleanupTimer) {
    clearInterval(idleCleanupTimer);
    idleCleanupTimer = null;
  }
}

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
 * per-tenant connection via mongoose.createConnection using maxPoolSize and dbName.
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
      touchTenantConnection(subdomain);
      return existingConnection;
    }
    tenantConnections.delete(subdomain);
    connectionLastUsed.delete(subdomain);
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
  const poolConfig = getPoolConfig();

  const connectPromise = (async () => {
    const options = {
      maxPoolSize: poolConfig.maxPoolSize,
      serverSelectionTimeoutMS: poolConfig.serverSelectionTimeoutMS,
      ...(dbName ? { dbName } : {}),
    };

    const conn = mongoose.createConnection(uri, options);

    if (typeof conn.on === 'function') {
      conn.on('connected', () => {
        console.log(
          `[TenantDB:${subdomain}] Connected to database "${dbLabel}" (maxPoolSize=${poolConfig.maxPoolSize})`
        );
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
          connectionLastUsed.delete(subdomain);
        }
      });
    }

    try {
      await waitForConnectionReady(conn);
      tenantConnections.set(subdomain, conn);
      touchTenantConnection(subdomain);
      startIdleConnectionCleanup();
      return conn;
    } catch (error) {
      tenantConnections.delete(subdomain);
      connectionLastUsed.delete(subdomain);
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
 * Closes any cached tenant connections that have been idle for at least idleTimeoutMs
 * (defaults to 30 minutes) and removes them from the cache.
 *
 * @param {number} [idleTimeoutMs]
 * @param {number} [now=Date.now()]
 * @returns {Promise<string[]>} Subdomains whose idle connections were closed
 */
async function closeIdleTenantConnections(
  idleTimeoutMs = getPoolConfig().idleTimeoutMs,
  now = Date.now()
) {
  const closedSubdomains = [];
  const closeTasks = [];

  for (const [subdomain, conn] of Array.from(tenantConnections.entries())) {
    const lastUsed = connectionLastUsed.get(subdomain) ?? 0;
    const idleMs = now - lastUsed;

    if (idleMs >= idleTimeoutMs) {
      tenantConnections.delete(subdomain);
      connectionLastUsed.delete(subdomain);
      closedSubdomains.push(subdomain);

      console.log(
        `[TenantDB:${subdomain}] Closing idle connection (idle ${Math.round(idleMs / 60000)}m)`
      );

      if (conn && typeof conn.close === 'function') {
        closeTasks.push(conn.close().catch(() => {}));
      }
    }
  }

  await Promise.all(closeTasks);
  return closedSubdomains;
}

/**
 * Closes all cached per-tenant Mongoose connections, stops the idle cleanup timer,
 * and clears internal tracking Maps (used during graceful server shutdown).
 *
 * @returns {Promise<void>}
 */
async function closeAllTenantConnections() {
  stopIdleConnectionCleanup();
  const entries = Array.from(tenantConnections.values());
  tenantConnections.clear();
  connectionLastUsed.clear();
  pendingConnections.clear();

  await Promise.all(
    entries.map((conn) =>
      conn && typeof conn.close === 'function' ? conn.close().catch(() => {}) : Promise.resolve()
    )
  );
}

module.exports = {
  tenantConnections,
  connectionLastUsed,
  pendingConnections,
  POOL_CONFIG,
  getPoolConfig,
  touchTenantConnection,
  startIdleConnectionCleanup,
  stopIdleConnectionCleanup,
  replaceUriDbName,
  resolveTenantUri,
  getTenantConnection,
  hasTenantConnection,
  closeIdleTenantConnections,
  closeAllTenantConnections,
};

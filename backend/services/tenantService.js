const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

const TENANT_MODEL_PATH = path.resolve(__dirname, '../models/Tenant.js');

/**
 * Default TTL for cached tenant lookups (5 minutes).
 */
const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000;

/**
 * In-memory cache mapping normalized tenant subdomain -> { tenant, expiresAt }.
 *
 * @type {Map<string, { tenant: object, expiresAt: number }>}
 */
const tenantCache = new Map();

/**
 * Normalizes a tenant subdomain string (trimmed and lowercased).
 *
 * @param {string} subdomain
 * @returns {string}
 */
function normalizeSubdomain(subdomain) {
  if (typeof subdomain !== 'string') {
    return '';
  }
  return subdomain.trim().toLowerCase();
}

/**
 * Resolves the configured cache TTL in milliseconds.
 *
 * @param {number} [ttlMs]
 * @returns {number}
 */
function resolveCacheTtlMs(ttlMs) {
  if (typeof ttlMs === 'number' && Number.isFinite(ttlMs) && ttlMs >= 0) {
    return ttlMs;
  }

  const envTtl = Number(process.env.TENANT_CACHE_TTL_MS);
  if (Number.isFinite(envTtl) && envTtl >= 0) {
    return envTtl;
  }

  return DEFAULT_CACHE_TTL_MS;
}

/**
 * Resolves the Mongoose Tenant model from the active registry or ../models/Tenant.js.
 *
 * @returns {import('mongoose').Model|null}
 */
function getTenantModel() {
  if (mongoose.models && mongoose.models.Tenant) {
    return mongoose.models.Tenant;
  }

  if (fs.existsSync(TENANT_MODEL_PATH)) {
    // Loaded dynamically so the service works cleanly in tests with mocked models
    // eslint-disable-next-line global-require
    return require('../models/Tenant');
  }

  return null;
}

/**
 * Queries the Master DB for a tenant document by normalized subdomain.
 *
 * @param {string} subdomain
 * @returns {Promise<object|null>}
 */
async function lookupTenantFromDb(subdomain) {
  const TenantModel = getTenantModel();
  if (TenantModel) {
    return TenantModel.findOne({ subdomain });
  }

  if (mongoose.connection && mongoose.connection.readyState === 1 && mongoose.connection.db) {
    return mongoose.connection.db.collection('tenants').findOne({ subdomain });
  }

  throw new Error('Master DB Tenant model or active connection is not available');
}

/**
 * Returns a cached tenant entry if present and unexpired, otherwise null.
 * Expired entries are evicted on read.
 *
 * @param {string} subdomain
 * @returns {object|null}
 */
function getCachedTenant(subdomain) {
  const key = normalizeSubdomain(subdomain);
  if (!key) {
    return null;
  }

  const entry = tenantCache.get(key);
  if (!entry) {
    return null;
  }

  if (entry.expiresAt <= Date.now()) {
    tenantCache.delete(key);
    return null;
  }

  return entry.tenant;
}

/**
 * Finds a tenant by subdomain using an in-memory TTL cache backed by the Master DB.
 * Missing (null) results are intentionally not cached so newly created tenants
 * become visible immediately.
 *
 * @param {string} subdomain - Raw tenant subdomain (case-insensitive)
 * @param {object} [options]
 * @param {number} [options.ttlMs] - Optional cache TTL override in milliseconds
 * @param {boolean} [options.bypassCache=false] - Force a fresh DB lookup and refresh cache
 * @param {(subdomain: string) => Promise<object|null>} [options.lookup] - Optional DB lookup override
 * @returns {Promise<object|null>}
 */
async function findTenantBySubdomain(subdomain, options = {}) {
  const key = normalizeSubdomain(subdomain);
  if (!key) {
    return null;
  }

  const { ttlMs, bypassCache = false, lookup = lookupTenantFromDb } = options;

  if (!bypassCache) {
    const cached = getCachedTenant(key);
    if (cached) {
      return cached;
    }
  }

  const tenant = await lookup(key);
  if (!tenant) {
    return null;
  }

  const effectiveTtl = resolveCacheTtlMs(ttlMs);
  if (effectiveTtl > 0) {
    tenantCache.set(key, {
      tenant,
      expiresAt: Date.now() + effectiveTtl,
    });
  } else {
    tenantCache.delete(key);
  }

  return tenant;
}

/**
 * Removes a single tenant subdomain from the in-memory cache.
 *
 * @param {string} subdomain
 * @returns {boolean} True if an entry was removed
 */
function invalidateTenantCache(subdomain) {
  const key = normalizeSubdomain(subdomain);
  if (!key) {
    return false;
  }
  return tenantCache.delete(key);
}

/**
 * Clears all cached tenant entries from memory.
 */
function clearTenantCache() {
  tenantCache.clear();
}

/**
 * Returns the number of entries currently stored in the tenant cache.
 *
 * @returns {number}
 */
function getTenantCacheSize() {
  return tenantCache.size;
}

module.exports = {
  DEFAULT_CACHE_TTL_MS,
  tenantCache,
  normalizeSubdomain,
  lookupTenantFromDb,
  getCachedTenant,
  findTenantBySubdomain,
  invalidateTenantCache,
  clearTenantCache,
  getTenantCacheSize,
};

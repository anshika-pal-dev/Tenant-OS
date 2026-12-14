const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { getSubdomain } = require('../utils/getSubdomain');

const TENANT_MODEL_PATH = path.resolve(__dirname, '../models/Tenant.js');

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
    // Loaded dynamically so the resolver works before and after branch merges
    // eslint-disable-next-line global-require
    return require('../models/Tenant');
  }

  return null;
}

/**
 * Looks up a tenant document by subdomain in the Master DB.
 *
 * @param {string} subdomain
 * @returns {Promise<object|null>}
 */
async function lookupTenantInMasterDb(subdomain) {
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
 * Extracts a raw host string from Express req.hostname, req.get('host'), or req.headers.host.
 *
 * @param {import('express').Request} req
 * @returns {string}
 */
function extractRawHost(req) {
  if (!req || typeof req !== 'object') {
    return '';
  }

  if (typeof req.hostname === 'string' && req.hostname.trim()) {
    return req.hostname.trim();
  }

  const headerHost =
    (typeof req.get === 'function' ? req.get('host') : null) ||
    req.headers?.host;

  if (typeof headerHost === 'string' && headerHost.trim()) {
    return headerHost.trim();
  }

  return '';
}

/**
 * Creates an Express middleware that resolves the tenant from the request subdomain
 * via Master DB lookup and attaches it to req.tenant.
 *
 * @param {object} [options]
 * @param {(subdomain: string) => Promise<object|null>} [options.findTenant] - Optional lookup function
 * @param {string} [options.baseDomain] - Optional BASE_DOMAIN override
 * @returns {import('express').RequestHandler}
 */
function createTenantResolver(options = {}) {
  const { findTenant = lookupTenantInMasterDb, baseDomain } = options;

  return async function tenantResolverMiddleware(req, res, next) {
    try {
      const rawHost = extractRawHost(req);
      if (!rawHost) {
        return res.status(400).json({
          error: 'Missing Host header',
          code: 'MISSING_HOST_HEADER',
          message: 'Request must include a valid Host header',
        });
      }

      const subdomain = getSubdomain(rawHost, baseDomain);
      if (!subdomain) {
        return res.status(404).json({
          error: 'Tenant not found',
          code: 'TENANT_SUBDOMAIN_MISSING',
          message: 'Subdomain could not be resolved from request host',
        });
      }

      const tenant = await findTenant(subdomain);
      if (!tenant) {
        return res.status(404).json({
          error: 'Tenant not found',
          code: 'TENANT_NOT_FOUND',
          subdomain,
          message: `No tenant registered for subdomain "${subdomain}"`,
        });
      }

      const tenantStatus =
        typeof tenant.status === 'string' ? tenant.status.trim().toLowerCase() : null;
      if ((tenantStatus && tenantStatus !== 'active') || tenant.isActive === false) {
        return res.status(403).json({
          error: 'Tenant inactive',
          code: 'TENANT_INACTIVE',
          status: tenantStatus || 'inactive',
          message: `Tenant "${subdomain}" is ${tenantStatus || 'inactive'} and cannot accept requests`,
        });
      }

      req.tenant = tenant;
      req.tenantSubdomain = subdomain;
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

const tenantResolver = createTenantResolver();

module.exports = tenantResolver;
module.exports.tenantResolver = tenantResolver;
module.exports.createTenantResolver = createTenantResolver;
module.exports.lookupTenantInMasterDb = lookupTenantInMasterDb;

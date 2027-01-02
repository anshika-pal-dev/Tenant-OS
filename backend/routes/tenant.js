const express = require('express');
const mongoose = require('mongoose');
const Tenant = require('../models/Tenant');
const verifyAuth = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const { getSubdomain } = require('../utils/getSubdomain');
const { findTenantBySubdomain } = require('../services/tenantService');

const router = express.Router();

const DEFAULT_BRANDING = {
  primaryColor: '#2563eb',
  secondaryColor: '#0f172a',
  logoUrl: '',
  appName: 'TenantOS'
};

const HEX_COLOR_REGEX = /^#(?:[0-9a-fA-F]{3}){1,2}$/;

function extractSubdomainFromHost(hostHeader = '') {
  const host = String(hostHeader).split(':')[0].trim().toLowerCase();
  if (!host || host === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    return null;
  }

  const baseDomain = (process.env.BASE_DOMAIN || '').trim().toLowerCase();
  if (baseDomain && host.endsWith(`.${baseDomain}`)) {
    const sub = host.slice(0, -(baseDomain.length + 1));
    return sub && sub !== 'www' ? sub : null;
  }

  const parts = host.split('.');
  if (parts.length >= 2 && parts[parts.length - 1] === 'localhost') {
    const sub = parts.slice(0, -1).join('.');
    return sub && sub !== 'www' ? sub : null;
  }

  if (parts.length >= 3 && parts[0] !== 'www') {
    return parts[0];
  }

  return null;
}

function formatBrandingResponse(tenant) {
  const rawBranding =
    tenant.branding && typeof tenant.branding.toObject === 'function'
      ? tenant.branding.toObject()
      : tenant.branding || {};

  return {
    tenantId: String(tenant._id),
    subdomain: tenant.subdomain,
    name: tenant.name,
    branding: {
      primaryColor: rawBranding.primaryColor || DEFAULT_BRANDING.primaryColor,
      secondaryColor: rawBranding.secondaryColor || DEFAULT_BRANDING.secondaryColor,
      logoUrl: rawBranding.logoUrl ?? DEFAULT_BRANDING.logoUrl,
      appName: rawBranding.appName || DEFAULT_BRANDING.appName
    }
  };
}

function validateBrandingPayload(payload = {}) {
  const updates = {};
  const errors = [];

  if (payload.primaryColor !== undefined) {
    if (typeof payload.primaryColor !== 'string' || !HEX_COLOR_REGEX.test(payload.primaryColor.trim())) {
      errors.push('primaryColor must be a valid hex color (e.g., #2563eb)');
    } else {
      updates.primaryColor = payload.primaryColor.trim();
    }
  }

  if (payload.secondaryColor !== undefined) {
    if (
      typeof payload.secondaryColor !== 'string' ||
      !HEX_COLOR_REGEX.test(payload.secondaryColor.trim())
    ) {
      errors.push('secondaryColor must be a valid hex color (e.g., #0f172a)');
    } else {
      updates.secondaryColor = payload.secondaryColor.trim();
    }
  }

  if (payload.logoUrl !== undefined) {
    if (typeof payload.logoUrl !== 'string') {
      errors.push('logoUrl must be a string');
    } else {
      updates.logoUrl = payload.logoUrl.trim();
    }
  }

  if (payload.appName !== undefined) {
    if (typeof payload.appName !== 'string' || !payload.appName.trim()) {
      errors.push('appName must be a non-empty string');
    } else {
      updates.appName = payload.appName.trim();
    }
  }

  return { updates, errors };
}

async function getTenantBrandingHandler(req, res) {
  try {
    if (req.tenant) {
      return res.status(200).json(formatBrandingResponse(req.tenant));
    }

    const queryTenantId =
      typeof req.query?.tenantId === 'string' ? req.query.tenantId.trim() : '';
    const querySubdomain =
      typeof req.query?.subdomain === 'string'
        ? req.query.subdomain.trim().toLowerCase()
        : '';
    const hostSubdomain = extractSubdomainFromHost(req.headers.host);
    const resolvedSubdomain = querySubdomain || hostSubdomain;

    let tenant = null;

    if (queryTenantId) {
      if (!mongoose.Types.ObjectId.isValid(queryTenantId)) {
        return res.status(400).json({ message: 'Invalid tenantId' });
      }
      tenant = await Tenant.findById(queryTenantId);
    } else if (resolvedSubdomain) {
      tenant = await Tenant.findOne({ subdomain: resolvedSubdomain });
    } else {
      return res.status(400).json({
        message: 'Tenant subdomain or tenantId is required'
      });
    }

    if (!tenant) {
      return res.status(404).json({ message: 'Tenant not found' });
    }

    return res.status(200).json(formatBrandingResponse(tenant));
  } catch (err) {
    console.error('Get tenant branding error:', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

async function updateTenantBrandingHandler(req, res) {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { updates, errors } = validateBrandingPayload(body);

    if (errors.length > 0) {
      return res.status(400).json({ message: errors.join('; '), errors });
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        message: 'At least one branding field (primaryColor, secondaryColor, logoUrl, appName) is required'
      });
    }

    const candidateTenantId =
      req.tenant?._id ||
      req.tenant?.id ||
      (typeof body.tenantId === 'string' && body.tenantId.trim() ? body.tenantId.trim() : '') ||
      (typeof req.user?.tenantId === 'string' && req.user.tenantId.trim()
        ? req.user.tenantId.trim()
        : '');

    const candidateSubdomain =
      req.tenant?.subdomain ||
      (typeof body.subdomain === 'string' && body.subdomain.trim()
        ? body.subdomain.trim().toLowerCase()
        : '') ||
      (typeof req.query?.subdomain === 'string' && req.query.subdomain.trim()
        ? req.query.subdomain.trim().toLowerCase()
        : '') ||
      extractSubdomainFromHost(req.headers.host) ||
      (typeof req.user?.subdomain === 'string' && req.user.subdomain.trim()
        ? req.user.subdomain.trim().toLowerCase()
        : '');

    let tenant = null;

    if (req.tenant && typeof req.tenant.save === 'function') {
      tenant = req.tenant;
    } else if (candidateTenantId) {
      if (!mongoose.Types.ObjectId.isValid(candidateTenantId)) {
        return res.status(400).json({ message: 'Invalid tenantId' });
      }
      tenant = await Tenant.findById(candidateTenantId);
    } else if (candidateSubdomain) {
      tenant = await Tenant.findOne({ subdomain: candidateSubdomain });
    } else {
      return res.status(400).json({
        message: 'Tenant identifier is required to update branding'
      });
    }

    if (!tenant) {
      return res.status(404).json({ message: 'Tenant not found' });
    }

    const currentBranding =
      tenant.branding && typeof tenant.branding.toObject === 'function'
        ? tenant.branding.toObject()
        : tenant.branding || {};

    tenant.branding = {
      ...DEFAULT_BRANDING,
      ...currentBranding,
      ...updates
    };

    await tenant.save();

    return res.status(200).json(formatBrandingResponse(tenant));
  } catch (err) {
    console.error('Update tenant branding error:', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

function formatPublicTenantResponse(tenant) {
  return {
    name: tenant.name,
    subdomain: tenant.subdomain
  };
}

async function getTenantPublicHandler(req, res, next) {
  try {
    let tenant = req.tenant;

    if (!tenant) {
      const subdomain = getSubdomain(req);
      if (!subdomain) {
        return res.status(404).json({
          error: 'Tenant not found',
          code: 'TENANT_SUBDOMAIN_MISSING',
          message: 'Subdomain could not be resolved from request host'
        });
      }

      tenant = await findTenantBySubdomain(subdomain);
      if (!tenant) {
        return res.status(404).json({
          error: 'Tenant not found',
          code: 'TENANT_NOT_FOUND',
          subdomain,
          message: `No tenant registered for subdomain "${subdomain}"`
        });
      }

      const tenantStatus =
        typeof tenant.status === 'string' ? tenant.status.trim().toLowerCase() : null;
      if ((tenantStatus && tenantStatus !== 'active') || tenant.isActive === false) {
        return res.status(403).json({
          error: 'Tenant inactive',
          code: 'TENANT_INACTIVE',
          status: tenantStatus || 'inactive',
          message: `Tenant "${subdomain}" is ${tenantStatus || 'inactive'} and cannot accept requests`
        });
      }
    }

    return res.status(200).json(formatPublicTenantResponse(tenant));
  } catch (err) {
    return next(err);
  }
}

router.get('/public', getTenantPublicHandler);
router.get('/branding', getTenantBrandingHandler);
router.put('/branding', verifyAuth, authorize('update', 'settings'), updateTenantBrandingHandler);

module.exports = router;
module.exports.tenantRouter = router;
module.exports.getTenantPublicHandler = getTenantPublicHandler;
module.exports.formatPublicTenantResponse = formatPublicTenantResponse;
module.exports.getTenantBrandingHandler = getTenantBrandingHandler;
module.exports.updateTenantBrandingHandler = updateTenantBrandingHandler;
module.exports.DEFAULT_BRANDING = DEFAULT_BRANDING;

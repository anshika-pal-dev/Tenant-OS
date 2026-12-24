const jwt = require('jsonwebtoken');

/**
 * Verifies the Bearer JWT and ensures the token's tenantId matches the resolved
 * req.tenant._id when tenant context is attached.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
function verifyAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Authorization token missing or malformed' });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({ message: 'Authorization token missing' });
    }

    const jwtSecret = process.env.JWT_SECRET || 'dev-secret-change-in-production';
    const decoded = jwt.verify(token, jwtSecret);

    if (req.tenant) {
      const rawRequestTenantId = req.tenant._id ?? req.tenant.id;
      const requestTenantId =
        rawRequestTenantId !== undefined && rawRequestTenantId !== null
          ? String(rawRequestTenantId).trim()
          : '';
      const tokenTenantId =
        decoded?.tenantId !== undefined && decoded?.tenantId !== null
          ? String(decoded.tenantId).trim()
          : '';

      if (!requestTenantId || !tokenTenantId || tokenTenantId !== requestTenantId) {
        return res.status(403).json({
          error: 'Forbidden',
          code: 'TENANT_MISMATCH',
          message: 'Token does not match the requested tenant',
        });
      }
    }

    req.user = {
      userId: decoded.userId,
      tenantId: decoded.tenantId,
      subdomain: decoded.subdomain ?? null,
      raw: decoded,
    };

    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Token has expired' });
    }
    return res.status(401).json({ message: 'Invalid or malformed token' });
  }
}

module.exports = verifyAuth;
module.exports.verifyAuth = verifyAuth;

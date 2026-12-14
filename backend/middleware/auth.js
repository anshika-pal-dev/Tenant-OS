const jwt = require('jsonwebtoken');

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

    req.user = {
      userId: decoded.userId,
      tenantId: decoded.tenantId,
      subdomain: decoded.subdomain ?? null,
      raw: decoded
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

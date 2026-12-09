const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { comparePassword } = require('../utils/password');
const verifyAuth = require('../middleware/auth');

const router = express.Router();
const meRouter = express.Router();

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

router.post('/login', async (req, res) => {
  try {
    const { email, password, subdomain: bodySubdomain, tenantId: bodyTenantId } = req.body || {};

    if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const resolvedSubdomain =
      req.tenant?.subdomain ||
      (typeof bodySubdomain === 'string' && bodySubdomain.trim()
        ? bodySubdomain.trim().toLowerCase()
        : extractSubdomainFromHost(req.headers.host));

    const query = { email: normalizedEmail };
    const effectiveTenantId = req.tenant?._id || req.tenant?.id || bodyTenantId;
    if (effectiveTenantId) {
      query.tenantId = effectiveTenantId;
    }

    const user = await User.findOne(query);
    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const isValidPassword = await comparePassword(password, user.passwordHash);
    if (!isValidPassword) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const tenantId = String(user.tenantId);
    const subdomain = resolvedSubdomain || null;
    const jwtSecret = process.env.JWT_SECRET || 'dev-secret-change-in-production';

    const token = jwt.sign(
      {
        userId: String(user._id),
        tenantId,
        subdomain
      },
      jwtSecret,
      { expiresIn: '1h' }
    );

    return res.status(200).json({
      token,
      expiresIn: '1h',
      user: {
        id: String(user._id),
        email: user.email,
        tenantId,
        subdomain,
        roleIds: user.roleIds || []
      }
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
});

function getMeHandler(req, res) {
  return res.status(200).json({
    user: req.user
  });
}

router.get('/me', verifyAuth, getMeHandler);
meRouter.get('/me', verifyAuth, getMeHandler);

module.exports = router;
module.exports.authRouter = router;
module.exports.meRouter = meRouter;
module.exports.getMeHandler = getMeHandler;

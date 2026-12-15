const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { comparePassword } = require('../utils/password');
const { getSubdomain } = require('../utils/getSubdomain');
const verifyAuth = require('../middleware/auth');

const router = express.Router();
const meRouter = express.Router();

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const effectiveTenantId = req.tenant?._id || req.tenant?.id;
    if (!effectiveTenantId) {
      return res.status(400).json({ message: 'Tenant context is required' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const resolvedSubdomain =
      req.tenant?.subdomain || req.tenantSubdomain || getSubdomain(req);

    const user = await User.findOne({
      email: normalizedEmail,
      tenantId: effectiveTenantId,
    });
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

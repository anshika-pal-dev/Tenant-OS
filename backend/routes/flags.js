const express = require('express');
const router = express.Router();
const verifyAuth = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const FeatureFlag = require('../models/FeatureFlag');

// GET /api/flags - list tenant feature flags
router.get('/', async (req, res, next) => {
  try {
    const FlagModel = req.db?.models?.FeatureFlag || FeatureFlag;
    const flags = await FlagModel.find({}).sort({ key: 1 }).lean();
    return res.json({ flags });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/flags/:key - upsert/toggle a feature flag by key
router.put('/:key', verifyAuth, authorize('update', 'settings'), async (req, res, next) => {
  try {
    const key = String(req.params.key || '').trim().toLowerCase();
    if (!key) {
      return res.status(400).json({ error: 'Flag key is required' });
    }

    const { enabled, description } = req.body || {};
    const update = {
      updatedBy: req.user?._id || req.user?.id || null,
    };
    if (typeof enabled === 'boolean') update.enabled = enabled;
    if (typeof description === 'string') update.description = description.trim();

    const FlagModel = req.db?.models?.FeatureFlag || FeatureFlag;
    const flag = await FlagModel.findOneAndUpdate(
      { key },
      { $set: update, $setOnInsert: { key } },
      { new: true, upsert: true, runValidators: true }
    );

    return res.json({ flag });
  } catch (err) {
    return next(err);
  }
});

module.exports = { flagsRouter: router };

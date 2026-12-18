const mongoose = require('mongoose');

const featureFlagSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true, lowercase: true },
    description: { type: String, default: '' },
    enabled: { type: Boolean, default: false },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

featureFlagSchema.index({ key: 1 }, { unique: true });

module.exports = mongoose.models.FeatureFlag || mongoose.model('FeatureFlag', featureFlagSchema);

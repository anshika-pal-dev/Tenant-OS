const mongoose = require('mongoose');

const SUBDOMAIN_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

const brandingSchema = new mongoose.Schema(
  {
    primaryColor: {
      type: String,
      trim: true,
      default: '#2563eb',
    },
    secondaryColor: {
      type: String,
      trim: true,
      default: '#0f172a',
    },
    logoUrl: {
      type: String,
      trim: true,
      default: '',
    },
    appName: {
      type: String,
      trim: true,
      default: 'TenantOS',
    },
  },
  { _id: false }
);

const tenantSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Tenant name is required'],
      trim: true,
    },
    subdomain: {
      type: String,
      required: [true, 'Tenant subdomain is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        SUBDOMAIN_REGEX,
        'Subdomain must contain only lowercase letters, numbers, and hyphens',
      ],
    },
    dbName: {
      type: String,
      required: [true, 'Tenant database name is required'],
      unique: true,
      trim: true,
    },
    connectionString: {
      type: String,
      required: [true, 'Tenant connection string is required'],
      trim: true,
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'suspended'],
      default: 'active',
      required: true,
    },
    branding: {
      type: brandingSchema,
      default: () => ({}),
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    collection: 'tenants',
  }
);

// Explicit unique index on subdomain for fast tenant lookups
tenantSchema.index({ subdomain: 1 }, { unique: true });

const Tenant = mongoose.models.Tenant || mongoose.model('Tenant', tenantSchema);

module.exports = Tenant;
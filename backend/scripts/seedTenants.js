const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { connectMasterDb, disconnectMasterDb } = require('../config/masterDb');
const { replaceUriDbName } = require('../config/tenantConnections');
const Tenant = require('../models/Tenant');
const User = require('../models/User');
const { hashPassword } = require('../utils/password');

const DEFAULT_SEED_PASSWORD = process.env.SEED_DEFAULT_PASSWORD || 'Password@123';

/**
 * Sample tenant definitions seeded into the Master DB.
 */
const SAMPLE_TENANTS = [
  {
    name: 'Company A',
    subdomain: 'company-a',
    dbName: 'tenant_company_a',
    status: 'active',
    branding: {
      primaryColor: '#2563eb',
      secondaryColor: '#0f172a',
      logoUrl: '',
      appName: 'Company A',
    },
  },
  {
    name: 'Company B',
    subdomain: 'company-b',
    dbName: 'tenant_company_b',
    status: 'active',
    branding: {
      primaryColor: '#059669',
      secondaryColor: '#064e3b',
      logoUrl: '',
      appName: 'Company B',
    },
  },
];

/**
 * Sample user definitions keyed by tenant subdomain.
 */
const SAMPLE_USERS = [
  {
    subdomain: 'company-a',
    email: 'admin@company-a.com',
  },
  {
    subdomain: 'company-b',
    email: 'admin@company-b.com',
  },
];

/**
 * Derives a tenant-specific MongoDB URI using TENANT_DB_BASE_URI or MASTER_DB_URI.
 *
 * @param {string} dbName
 * @returns {string}
 */
function buildTenantConnectionString(dbName) {
  const baseUri = process.env.TENANT_DB_BASE_URI || process.env.MASTER_DB_URI || '';
  return replaceUriDbName(baseUri, dbName);
}

/**
 * Idempotently seeds sample tenants (company-a, company-b) and one sample user
 * per tenant into the Master DB.
 *
 * @param {object} [options]
 * @param {string} [options.password] - Plaintext password to hash for sample users
 * @returns {Promise<{ tenants: object[], users: object[] }>}
 */
async function seedTenants(options = {}) {
  const password = options.password || DEFAULT_SEED_PASSWORD;
  const passwordHash = await hashPassword(password);

  const tenants = [];
  const tenantBySubdomain = new Map();

  for (const tenantData of SAMPLE_TENANTS) {
    const connectionString = buildTenantConnectionString(tenantData.dbName);

    const tenant = await Tenant.findOneAndUpdate(
      { subdomain: tenantData.subdomain },
      {
        $set: {
          name: tenantData.name,
          dbName: tenantData.dbName,
          connectionString,
          status: tenantData.status,
          branding: tenantData.branding,
        },
        $setOnInsert: {
          subdomain: tenantData.subdomain,
        },
      },
      { new: true, upsert: true, runValidators: true }
    );

    tenants.push(tenant);
    tenantBySubdomain.set(tenant.subdomain, tenant);
    console.log(`[Seed] Upserted tenant: ${tenant.name} (${tenant.subdomain})`);
  }

  const users = [];

  for (const userData of SAMPLE_USERS) {
    const tenant = tenantBySubdomain.get(userData.subdomain);
    if (!tenant) {
      throw new Error(`Tenant "${userData.subdomain}" not found while seeding user ${userData.email}`);
    }

    const user = await User.findOneAndUpdate(
      { tenantId: tenant._id, email: userData.email.toLowerCase() },
      {
        $set: {
          passwordHash,
        },
        $setOnInsert: {
          email: userData.email.toLowerCase(),
          tenantId: tenant._id,
          roleIds: [],
        },
      },
      { new: true, upsert: true, runValidators: true }
    );

    users.push(user);
    console.log(`[Seed] Upserted user: ${user.email} for tenant ${tenant.subdomain}`);
  }

  return { tenants, users };
}

async function runSeedCli() {
  try {
    await connectMasterDb(process.env.MASTER_DB_URI);
    await seedTenants();
    console.log('[Seed] Done seeding tenants and sample users.');
  } catch (error) {
    console.error('[Seed] Failed to seed Master DB:', error.message);
    process.exitCode = 1;
  } finally {
    await disconnectMasterDb();
  }
}

if (require.main === module) {
  runSeedCli();
}

module.exports = {
  SAMPLE_TENANTS,
  SAMPLE_USERS,
  buildTenantConnectionString,
  seedTenants,
};

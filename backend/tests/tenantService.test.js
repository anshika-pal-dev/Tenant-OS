const mongoose = require('mongoose');
const {
  DEFAULT_CACHE_TTL_MS,
  tenantCache,
  normalizeSubdomain,
  getCachedTenant,
  findTenantBySubdomain,
  invalidateTenantCache,
  clearTenantCache,
  getTenantCacheSize,
} = require('../services/tenantService');

const MOCK_TENANT_A = {
  _id: '65f000000000000000000001',
  name: 'Company A',
  subdomain: 'company-a',
  dbName: 'tenant_company_a',
  connectionString: 'mongodb://127.0.0.1:27017/tenant_company_a',
  status: 'active',
};

const MOCK_TENANT_B = {
  _id: '65f000000000000000000002',
  name: 'Company B',
  subdomain: 'company-b',
  dbName: 'tenant_company_b',
  connectionString: 'mongodb://127.0.0.1:27017/tenant_company_b',
  status: 'active',
};

describe('tenantService', () => {
  const originalTenantModel = mongoose.models.Tenant;
  const originalEnvTtl = process.env.TENANT_CACHE_TTL_MS;

  beforeEach(() => {
    clearTenantCache();
    delete process.env.TENANT_CACHE_TTL_MS;
  });

  afterEach(() => {
    jest.restoreAllMocks();
    clearTenantCache();

    if (originalTenantModel) {
      mongoose.models.Tenant = originalTenantModel;
    } else {
      delete mongoose.models.Tenant;
    }

    if (originalEnvTtl !== undefined) {
      process.env.TENANT_CACHE_TTL_MS = originalEnvTtl;
    } else {
      delete process.env.TENANT_CACHE_TTL_MS;
    }
  });

  test('normalizeSubdomain trims, lowercases, and rejects non-strings', () => {
    expect(normalizeSubdomain('  Company-A  ')).toBe('company-a');
    expect(normalizeSubdomain('COMPANY-B')).toBe('company-b');
    expect(normalizeSubdomain('')).toBe('');
    expect(normalizeSubdomain(null)).toBe('');
    expect(normalizeSubdomain(undefined)).toBe('');
    expect(normalizeSubdomain(123)).toBe('');
  });

  test('fetches from lookup on cache miss and serves subsequent reads from memory', async () => {
    const lookup = jest.fn(async (subdomain) =>
      subdomain === 'company-a' ? MOCK_TENANT_A : null
    );

    const first = await findTenantBySubdomain('Company-A', { lookup });
    const second = await findTenantBySubdomain('  company-a ', { lookup });

    expect(first).toBe(MOCK_TENANT_A);
    expect(second).toBe(MOCK_TENANT_A);
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(lookup).toHaveBeenCalledWith('company-a');
    expect(getTenantCacheSize()).toBe(1);
    expect(getCachedTenant('company-a')).toBe(MOCK_TENANT_A);
  });

  test('caches multiple tenants independently', async () => {
    const tenants = {
      'company-a': MOCK_TENANT_A,
      'company-b': MOCK_TENANT_B,
    };
    const lookup = jest.fn(async (subdomain) => tenants[subdomain] || null);

    const tenantA = await findTenantBySubdomain('company-a', { lookup });
    const tenantB = await findTenantBySubdomain('company-b', { lookup });
    const tenantAAgain = await findTenantBySubdomain('company-a', { lookup });

    expect(tenantA).toBe(MOCK_TENANT_A);
    expect(tenantB).toBe(MOCK_TENANT_B);
    expect(tenantAAgain).toBe(MOCK_TENANT_A);
    expect(lookup).toHaveBeenCalledTimes(2);
    expect(getTenantCacheSize()).toBe(2);
  });

  test('does not cache null results when a tenant is not found', async () => {
    const lookup = jest
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(MOCK_TENANT_A);

    const first = await findTenantBySubdomain('company-a', { lookup });
    const second = await findTenantBySubdomain('company-a', { lookup });

    expect(first).toBeNull();
    expect(second).toBe(MOCK_TENANT_A);
    expect(lookup).toHaveBeenCalledTimes(2);
    expect(getTenantCacheSize()).toBe(1);
  });

  test('returns null without calling lookup for empty or invalid subdomains', async () => {
    const lookup = jest.fn();

    expect(await findTenantBySubdomain('', { lookup })).toBeNull();
    expect(await findTenantBySubdomain('   ', { lookup })).toBeNull();
    expect(await findTenantBySubdomain(null, { lookup })).toBeNull();
    expect(await findTenantBySubdomain(undefined, { lookup })).toBeNull();
    expect(lookup).not.toHaveBeenCalled();
  });

  test('evicts expired cache entries based on TTL and re-fetches from DB', async () => {
    let now = 1_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);

    const updatedTenant = { ...MOCK_TENANT_A, name: 'Company A Updated' };
    const lookup = jest
      .fn()
      .mockResolvedValueOnce(MOCK_TENANT_A)
      .mockResolvedValueOnce(updatedTenant);

    const first = await findTenantBySubdomain('company-a', { lookup, ttlMs: 5000 });
    expect(first).toBe(MOCK_TENANT_A);

    // Still valid before TTL expires
    now += 4999;
    const cached = await findTenantBySubdomain('company-a', { lookup, ttlMs: 5000 });
    expect(cached).toBe(MOCK_TENANT_A);
    expect(lookup).toHaveBeenCalledTimes(1);

    // Expired at TTL boundary
    now += 1;
    expect(getCachedTenant('company-a')).toBeNull();
    expect(getTenantCacheSize()).toBe(0);

    const refreshed = await findTenantBySubdomain('company-a', { lookup, ttlMs: 5000 });
    expect(refreshed).toBe(updatedTenant);
    expect(lookup).toHaveBeenCalledTimes(2);
  });

  test('uses DEFAULT_CACHE_TTL_MS when no TTL override or env var is provided', async () => {
    const now = 5_000_000;
    jest.spyOn(Date, 'now').mockReturnValue(now);

    const lookup = jest.fn(async () => MOCK_TENANT_A);
    await findTenantBySubdomain('company-a', { lookup });

    expect(tenantCache.get('company-a').expiresAt).toBe(now + DEFAULT_CACHE_TTL_MS);
  });

  test('supports bypassCache option to force a fresh lookup and refresh cache', async () => {
    const updatedTenant = { ...MOCK_TENANT_A, name: 'Company A Renamed' };
    const lookup = jest
      .fn()
      .mockResolvedValueOnce(MOCK_TENANT_A)
      .mockResolvedValueOnce(updatedTenant);

    await findTenantBySubdomain('company-a', { lookup });
    const bypassed = await findTenantBySubdomain('company-a', {
      lookup,
      bypassCache: true,
    });
    const afterBypass = await findTenantBySubdomain('company-a', { lookup });

    expect(bypassed).toBe(updatedTenant);
    expect(afterBypass).toBe(updatedTenant);
    expect(lookup).toHaveBeenCalledTimes(2);
  });

  test('does not cache entries when ttlMs is 0 and clears any prior entry', async () => {
    const lookup = jest.fn(async () => MOCK_TENANT_A);

    await findTenantBySubdomain('company-a', { lookup, ttlMs: 10000 });
    expect(getTenantCacheSize()).toBe(1);

    await findTenantBySubdomain('company-a', {
      lookup,
      ttlMs: 0,
      bypassCache: true,
    });
    expect(getTenantCacheSize()).toBe(0);
  });

  test('invalidateTenantCache and clearTenantCache manage cached entries', async () => {
    const tenants = {
      'company-a': MOCK_TENANT_A,
      'company-b': MOCK_TENANT_B,
    };
    const lookup = jest.fn(async (subdomain) => tenants[subdomain] || null);

    await findTenantBySubdomain('company-a', { lookup });
    await findTenantBySubdomain('company-b', { lookup });
    expect(getTenantCacheSize()).toBe(2);

    expect(invalidateTenantCache('COMPANY-A')).toBe(true);
    expect(invalidateTenantCache('company-a')).toBe(false);
    expect(invalidateTenantCache('')).toBe(false);
    expect(getTenantCacheSize()).toBe(1);
    expect(getCachedTenant('company-a')).toBeNull();
    expect(getCachedTenant('company-b')).toBe(MOCK_TENANT_B);

    clearTenantCache();
    expect(getTenantCacheSize()).toBe(0);
    expect(getCachedTenant('company-b')).toBeNull();
  });

  test('queries mongoose.models.Tenant.findOne by default and caches the result', async () => {
    mongoose.models.Tenant = {
      findOne: jest.fn(async ({ subdomain }) =>
        subdomain === 'company-a' ? MOCK_TENANT_A : null
      ),
    };

    const first = await findTenantBySubdomain('company-a');
    const second = await findTenantBySubdomain('company-a');

    expect(first).toBe(MOCK_TENANT_A);
    expect(second).toBe(MOCK_TENANT_A);
    expect(mongoose.models.Tenant.findOne).toHaveBeenCalledTimes(1);
    expect(mongoose.models.Tenant.findOne).toHaveBeenCalledWith({
      subdomain: 'company-a',
    });
  });

  test('propagates database lookup errors without caching anything', async () => {
    const lookup = jest.fn(async () => {
      throw new Error('Master DB read failed');
    });

    await expect(findTenantBySubdomain('company-a', { lookup })).rejects.toThrow(
      'Master DB read failed'
    );
    expect(getTenantCacheSize()).toBe(0);
  });
});

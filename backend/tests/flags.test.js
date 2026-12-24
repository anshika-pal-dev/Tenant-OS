const request = require('supertest');
const { createApp } = require('../app');

describe('feature flags API routes', () => {
  function buildMockFlagsApp() {
    const store = new Map();
    const mockFlagModel = {
      find: () => ({
        sort: () => ({
          lean: async () => Array.from(store.values()),
        }),
      }),
      findOneAndUpdate: async (filter, update) => {
        const existing = store.get(filter.key) || { key: filter.key, enabled: false };
        const next = {
          ...existing,
          ...(update.$setOnInsert || {}),
          ...(update.$set || {}),
          key: filter.key,
        };
        store.set(filter.key, next);
        return next;
      },
    };

    return createApp({
      tenantMiddleware: (req, _res, next) => {
        req.tenant = { _id: 't1', subdomain: 'company-a' };
        next();
      },
      tenantDbMiddleware: (req, _res, next) => {
        req.db = { models: { FeatureFlag: mockFlagModel } };
        next();
      },
    });
  }

  test('rejects unauthenticated PUT /api/flags/:key and lists flags on GET /api/flags', async () => {
    const app = buildMockFlagsApp();

    const unauthPut = await request(app)
      .put('/api/flags/billing_v2')
      .send({ enabled: true });
    expect([401, 403]).toContain(unauthPut.status);

    const listRes = await request(app).get('/api/flags');
    expect(listRes.status).toBe(200);
    expect(Array.isArray(listRes.body.flags)).toBe(true);
  });
});

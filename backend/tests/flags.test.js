const assert = require('node:assert/strict');
const { createApp } = require('../app');

async function run() {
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

  const app = createApp({
    tenantMiddleware: (req, _res, next) => {
      req.tenant = { _id: 't1' };
      next();
    },
    tenantDbMiddleware: (req, _res, next) => {
      req.db = { models: { FeatureFlag: mockFlagModel } };
      next();
    },
  });

  const server = app.listen(0);
  try {
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    const unauthPut = await fetch(`${base}/api/flags/billing_v2`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: true }),
    });
    assert.ok([401, 403].includes(unauthPut.status), `Expected 401/403, got ${unauthPut.status}`);

    const listRes = await fetch(`${base}/api/flags`);
    assert.equal(listRes.status, 200);
    const listBody = await listRes.json();
    assert.ok(Array.isArray(listBody.flags));
  } finally {
    server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});

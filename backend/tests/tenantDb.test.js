const EventEmitter = require('events');
const express = require('express');
const mongoose = require('mongoose');
const request = require('supertest');
const { createTenantResolver } = require('../middleware/tenantResolver');
const tenantDb = require('../middleware/tenantDb');
const { createTenantDbMiddleware } = tenantDb;
const { closeAllTenantConnections } = require('../config/tenantConnections');

const TENANTS = {
  'company-a': {
    _id: '65f000000000000000000001',
    name: 'Company A',
    subdomain: 'company-a',
    dbName: 'tenant_company_a',
    connectionString: 'mongodb://127.0.0.1:27017/tenant_company_a',
    status: 'active',
  },
  'company-b': {
    _id: '65f000000000000000000002',
    name: 'Company B',
    subdomain: 'company-b',
    dbName: 'tenant_company_b',
    connectionString: 'mongodb://127.0.0.1:27017/tenant_company_b',
    status: 'active',
  },
};

function makeMockConn(dbName) {
  const conn = new EventEmitter();
  conn.name = dbName;
  conn.readyState = 1;
  conn.close = jest.fn(async () => {
    conn.readyState = 0;
    conn.emit('close');
  });
  conn.asPromise = jest.fn(async () => conn);
  return conn;
}

describe('tenantDb middleware (supertest)', () => {
  beforeEach(async () => {
    await closeAllTenantConnections();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await closeAllTenantConnections();
  });

  test('injects req.db after tenantResolver and reuses open connections across requests', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    const createConnSpy = jest
      .spyOn(mongoose, 'createConnection')
      .mockImplementation((uri, opts) => makeMockConn(opts?.dbName || uri));

    const testApp = express();
    testApp.use(createTenantResolver({ findTenant: async (sub) => TENANTS[sub] || null }));
    testApp.use(tenantDb);
    testApp.get('/db-check', (req, res) => {
      res.status(200).json({
        subdomain: req.tenant.subdomain,
        dbName: req.db?.name,
        readyState: req.db?.readyState,
      });
    });

    const firstA = await request(testApp).get('/db-check').set('Host', 'company-a.localhost');
    const secondA = await request(testApp).get('/db-check').set('Host', 'company-a.localhost');
    const firstB = await request(testApp).get('/db-check').set('Host', 'company-b.localhost');

    expect(firstA.status).toBe(200);
    expect(firstA.body).toEqual({
      subdomain: 'company-a',
      dbName: 'tenant_company_a',
      readyState: 1,
    });
    expect(secondA.status).toBe(200);
    expect(secondA.body.dbName).toBe('tenant_company_a');

    expect(firstB.status).toBe(200);
    expect(firstB.body).toEqual({
      subdomain: 'company-b',
      dbName: 'tenant_company_b',
      readyState: 1,
    });

    // Only 2 connections created across 3 requests (1 per tenant)
    expect(createConnSpy).toHaveBeenCalledTimes(2);
  });

  test('reuses an already-attached open req.db without calling getConnection', async () => {
    const existingDb = makeMockConn('preattached_db');
    const getConnectionSpy = jest.fn();

    const testApp = express();
    testApp.use((req, res, next) => {
      req.tenant = TENANTS['company-a'];
      req.db = existingDb;
      next();
    });
    testApp.use(createTenantDbMiddleware({ getConnection: getConnectionSpy }));
    testApp.get('/db-check', (req, res) => {
      res.status(200).json({ dbName: req.db.name });
    });

    const res = await request(testApp).get('/db-check');
    expect(res.status).toBe(200);
    expect(res.body.dbName).toBe('preattached_db');
    expect(getConnectionSpy).not.toHaveBeenCalled();
  });

  test('returns 500 JSON when req.tenant is missing', async () => {
    const testApp = express();
    testApp.use(tenantDb);
    testApp.get('/db-check', (req, res) => res.status(200).json({ ok: true }));

    const res = await request(testApp).get('/db-check');
    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({
      error: 'Tenant context missing',
      code: 'TENANT_CONTEXT_MISSING',
    });
  });

  test('forwards connection failure with 503 status to Express error handler', async () => {
    const testApp = express();
    testApp.use((req, res, next) => {
      req.tenant = TENANTS['company-a'];
      next();
    });
    testApp.use(
      createTenantDbMiddleware({
        getConnection: async () => {
          throw new Error('Tenant DB connection timed out');
        },
      })
    );
    testApp.get('/db-check', (req, res) => res.status(200).json({ ok: true }));
    // eslint-disable-next-line no-unused-vars
    testApp.use((err, req, res, next) => {
      res.status(err.status || 500).json({ error: err.message });
    });

    const res = await request(testApp).get('/db-check');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ error: 'Tenant DB connection timed out' });
  });
});

const EventEmitter = require('events');
const mongoose = require('mongoose');
const {
  tenantConnections,
  connectionLastUsed,
  POOL_CONFIG,
  getPoolConfig,
  touchTenantConnection,
  startIdleConnectionCleanup,
  stopIdleConnectionCleanup,
  replaceUriDbName,
  resolveTenantUri,
  getTenantConnection,
  hasTenantConnection,
  closeIdleTenantConnections,
  closeAllTenantConnections,
} = require('../config/tenantConnections');
const masterDb = require('../config/masterDb');
const { createShutdownHandler } = require('../server');

function createMockConnection({ shouldFail = false, readyStateAfterConnect = 1 } = {}) {
  const conn = new EventEmitter();
  conn.readyState = 2; // connecting
  conn.close = jest.fn(async () => {
    conn.readyState = 0;
    conn.emit('close');
  });
  conn.asPromise = jest.fn(async () => {
    if (shouldFail) {
      const err = new Error('Connection refused');
      conn.emit('error', err);
      throw err;
    }
    conn.readyState = readyStateAfterConnect;
    conn.emit('connected');
    return conn;
  });
  return conn;
}

describe('tenantConnections manager', () => {
  const originalMasterUri = process.env.MASTER_DB_URI;
  const originalBaseUri = process.env.TENANT_DB_BASE_URI;
  const originalMaxPoolSize = process.env.TENANT_DB_MAX_POOL_SIZE;
  const originalIdleTimeout = process.env.TENANT_DB_IDLE_TIMEOUT_MS;

  beforeEach(async () => {
    await closeAllTenantConnections();
    delete process.env.MASTER_DB_URI;
    delete process.env.TENANT_DB_BASE_URI;
    delete process.env.TENANT_DB_MAX_POOL_SIZE;
    delete process.env.TENANT_DB_IDLE_TIMEOUT_MS;
  });

  afterEach(async () => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    await closeAllTenantConnections();
    if (originalMasterUri !== undefined) {
      process.env.MASTER_DB_URI = originalMasterUri;
    } else {
      delete process.env.MASTER_DB_URI;
    }
    if (originalBaseUri !== undefined) {
      process.env.TENANT_DB_BASE_URI = originalBaseUri;
    } else {
      delete process.env.TENANT_DB_BASE_URI;
    }
    if (originalMaxPoolSize !== undefined) {
      process.env.TENANT_DB_MAX_POOL_SIZE = originalMaxPoolSize;
    } else {
      delete process.env.TENANT_DB_MAX_POOL_SIZE;
    }
    if (originalIdleTimeout !== undefined) {
      process.env.TENANT_DB_IDLE_TIMEOUT_MS = originalIdleTimeout;
    } else {
      delete process.env.TENANT_DB_IDLE_TIMEOUT_MS;
    }
  });

  test('replaceUriDbName preserves query string and replica-set hosts', () => {
    expect(
      replaceUriDbName('mongodb://localhost:27017/tenantos_master', 'tenant_company_a')
    ).toBe('mongodb://localhost:27017/tenant_company_a');

    expect(
      replaceUriDbName(
        'mongodb+srv://user:pass@cluster.mongodb.net/master?retryWrites=true',
        'tenant_company_b'
      )
    ).toBe('mongodb+srv://user:pass@cluster.mongodb.net/tenant_company_b?retryWrites=true');

    expect(
      replaceUriDbName(
        'mongodb://h1:27017,h2:27017/master?replicaSet=rs0',
        'tenant_acme'
      )
    ).toBe('mongodb://h1:27017,h2:27017/tenant_acme?replicaSet=rs0');
  });

  test('resolveTenantUri prefers tenant.connectionString and falls back to MASTER_DB_URI + dbName', () => {
    process.env.MASTER_DB_URI = 'mongodb://127.0.0.1:27017/tenantos_master';

    expect(
      resolveTenantUri({
        subdomain: 'company-a',
        dbName: 'tenant_company_a',
        connectionString: 'mongodb://custom-host:27017/tenant_company_a',
      })
    ).toBe('mongodb://custom-host:27017/tenant_company_a');

    expect(
      resolveTenantUri({
        subdomain: 'company-b',
        dbName: 'tenant_company_b',
      })
    ).toBe('mongodb://127.0.0.1:27017/tenant_company_b');
  });

  test('creates separate connections per tenant and caches them by subdomain', async () => {
    process.env.MASTER_DB_URI = 'mongodb://127.0.0.1:27017/tenantos_master';
    const connA = createMockConnection();
    const connB = createMockConnection();

    const spy = jest
      .spyOn(mongoose, 'createConnection')
      .mockReturnValueOnce(connA)
      .mockReturnValueOnce(connB);
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});

    const gotA1 = await getTenantConnection({
      subdomain: 'Company-A',
      dbName: 'tenant_company_a',
    });
    const gotA2 = await getTenantConnection({
      subdomain: 'company-a',
      dbName: 'tenant_company_a',
    });
    const gotB = await getTenantConnection({
      subdomain: 'company-b',
      dbName: 'tenant_company_b',
    });

    expect(gotA1).toBe(connA);
    expect(gotA2).toBe(connA);
    expect(gotB).toBe(connB);
    expect(gotA1).not.toBe(gotB);
    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy).toHaveBeenNthCalledWith(
      1,
      'mongodb://127.0.0.1:27017/tenant_company_a',
      expect.objectContaining({ dbName: 'tenant_company_a' })
    );
    expect(spy).toHaveBeenNthCalledWith(
      2,
      'mongodb://127.0.0.1:27017/tenant_company_b',
      expect.objectContaining({ dbName: 'tenant_company_b' })
    );
    expect(hasTenantConnection('company-a')).toBe(true);
    expect(tenantConnections.size).toBe(2);
    expect(logSpy).toHaveBeenCalledWith(
      expect.stringContaining('[TenantDB:company-a] Connected')
    );
  });

  test('deduplicates concurrent connection requests for the same subdomain', async () => {
    const conn = createMockConnection();
    const spy = jest.spyOn(mongoose, 'createConnection').mockReturnValue(conn);
    jest.spyOn(console, 'log').mockImplementation(() => {});

    const tenant = {
      subdomain: 'company-a',
      dbName: 'tenant_company_a',
      connectionString: 'mongodb://127.0.0.1:27017/tenant_company_a',
    };

    const [c1, c2] = await Promise.all([
      getTenantConnection(tenant),
      getTenantConnection(tenant),
    ]);

    expect(c1).toBe(conn);
    expect(c2).toBe(conn);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  test('recreates connection if cached entry became disconnected (readyState === 0)', async () => {
    const staleConn = createMockConnection();
    const freshConn = createMockConnection();
    const spy = jest
      .spyOn(mongoose, 'createConnection')
      .mockReturnValueOnce(staleConn)
      .mockReturnValueOnce(freshConn);
    jest.spyOn(console, 'log').mockImplementation(() => {});

    const tenant = {
      subdomain: 'company-a',
      dbName: 'tenant_company_a',
      connectionString: 'mongodb://127.0.0.1:27017/tenant_company_a',
    };

    await getTenantConnection(tenant);
    staleConn.readyState = 0;

    const nextConn = await getTenantConnection(tenant);
    expect(nextConn).toBe(freshConn);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  test('logs connection errors and does not cache failed connections', async () => {
    const badConn = createMockConnection({ shouldFail: true });
    jest.spyOn(mongoose, 'createConnection').mockReturnValue(badConn);
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    await expect(
      getTenantConnection({
        subdomain: 'broken-co',
        dbName: 'tenant_broken',
        connectionString: 'mongodb://127.0.0.1:27017/tenant_broken',
      })
    ).rejects.toThrow('Connection refused');

    expect(errSpy).toHaveBeenCalledWith(
      expect.stringContaining('[TenantDB:broken-co] Connection error'),
      'Connection refused'
    );
    expect(hasTenantConnection('broken-co')).toBe(false);
    expect(badConn.close).toHaveBeenCalled();
  });

  test('validates required tenant subdomain and dbName/connectionString', async () => {
    await expect(getTenantConnection(null)).rejects.toThrow(/subdomain is required/);
    await expect(getTenantConnection({ subdomain: 'company-a' })).rejects.toThrow(
      /Missing connectionString or dbName/
    );
  });

  test('closeAllTenantConnections closes open connections and clears Map', async () => {
    const connA = createMockConnection();
    const connB = createMockConnection();
    jest
      .spyOn(mongoose, 'createConnection')
      .mockReturnValueOnce(connA)
      .mockReturnValueOnce(connB);
    jest.spyOn(console, 'log').mockImplementation(() => {});

    await getTenantConnection({
      subdomain: 'company-a',
      dbName: 'tenant_company_a',
      connectionString: 'mongodb://127.0.0.1:27017/tenant_company_a',
    });
    await getTenantConnection({
      subdomain: 'company-b',
      dbName: 'tenant_company_b',
      connectionString: 'mongodb://127.0.0.1:27017/tenant_company_b',
    });

    await closeAllTenantConnections();

    expect(connA.close).toHaveBeenCalledTimes(1);
    expect(connB.close).toHaveBeenCalledTimes(1);
    expect(tenantConnections.size).toBe(0);
    expect(connectionLastUsed.size).toBe(0);
  });

  test('passes configured maxPoolSize (default 10 and env override) to mongoose.createConnection', async () => {
    const connA = createMockConnection();
    const connB = createMockConnection();
    const spy = jest
      .spyOn(mongoose, 'createConnection')
      .mockReturnValueOnce(connA)
      .mockReturnValueOnce(connB);
    jest.spyOn(console, 'log').mockImplementation(() => {});

    await getTenantConnection({
      subdomain: 'company-a',
      dbName: 'tenant_company_a',
      connectionString: 'mongodb://127.0.0.1:27017/tenant_company_a',
    });

    process.env.TENANT_DB_MAX_POOL_SIZE = '25';
    expect(getPoolConfig().maxPoolSize).toBe(25);

    await getTenantConnection({
      subdomain: 'company-b',
      dbName: 'tenant_company_b',
      connectionString: 'mongodb://127.0.0.1:27017/tenant_company_b',
    });

    expect(spy).toHaveBeenNthCalledWith(
      1,
      expect.any(String),
      expect.objectContaining({ maxPoolSize: POOL_CONFIG.maxPoolSize })
    );
    expect(spy).toHaveBeenNthCalledWith(
      2,
      expect.any(String),
      expect.objectContaining({ maxPoolSize: 25 })
    );
  });

  test('closes connections idle for 30+ minutes while keeping recently used connections open', async () => {
    const connA = createMockConnection();
    const connB = createMockConnection();
    jest
      .spyOn(mongoose, 'createConnection')
      .mockReturnValueOnce(connA)
      .mockReturnValueOnce(connB);
    jest.spyOn(console, 'log').mockImplementation(() => {});

    const startTime = 1_000_000;
    const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(startTime);

    await getTenantConnection({
      subdomain: 'company-a',
      dbName: 'tenant_company_a',
      connectionString: 'mongodb://127.0.0.1:27017/tenant_company_a',
    });
    await getTenantConnection({
      subdomain: 'company-b',
      dbName: 'tenant_company_b',
      connectionString: 'mongodb://127.0.0.1:27017/tenant_company_b',
    });

    // Touch company-b after 20 minutes; leave company-a idle
    nowSpy.mockReturnValue(startTime + 20 * 60 * 1000);
    await getTenantConnection({
      subdomain: 'company-b',
      dbName: 'tenant_company_b',
    });

    // Check at +31 minutes: company-a is idle 31m (>= 30m), company-b only 11m
    const checkTime = startTime + 31 * 60 * 1000;
    const closed = await closeIdleTenantConnections(POOL_CONFIG.idleTimeoutMs, checkTime);

    expect(closed).toEqual(['company-a']);
    expect(connA.close).toHaveBeenCalledTimes(1);
    expect(connB.close).not.toHaveBeenCalled();
    expect(hasTenantConnection('company-a')).toBe(false);
    expect(hasTenantConnection('company-b')).toBe(true);
  });

  test('background idle cleanup timer evicts expired connections automatically', async () => {
    jest.useFakeTimers();
    jest.spyOn(console, 'log').mockImplementation(() => {});

    const connA = createMockConnection();
    jest.spyOn(mongoose, 'createConnection').mockReturnValue(connA);

    await getTenantConnection({
      subdomain: 'company-a',
      dbName: 'tenant_company_a',
      connectionString: 'mongodb://127.0.0.1:27017/tenant_company_a',
    });

    // Override last-used to 31 minutes ago and stop/restart timer with short interval
    stopIdleConnectionCleanup();
    touchTenantConnection('company-a', Date.now() - 31 * 60 * 1000);
    startIdleConnectionCleanup(1000, 30 * 60 * 1000);

    await jest.advanceTimersByTimeAsync(1000);

    expect(connA.close).toHaveBeenCalledTimes(1);
    expect(hasTenantConnection('company-a')).toBe(false);
  });

  test('server shutdown handler closes HTTP server, all tenant connections, and Master DB', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    const connA = createMockConnection();
    jest.spyOn(mongoose, 'createConnection').mockReturnValue(connA);
    const disconnectMasterSpy = jest
      .spyOn(masterDb, 'disconnectMasterDb')
      .mockResolvedValue(undefined);

    await getTenantConnection({
      subdomain: 'company-a',
      dbName: 'tenant_company_a',
      connectionString: 'mongodb://127.0.0.1:27017/tenant_company_a',
    });

    const mockServer = {
      close: jest.fn((cb) => cb()),
    };
    const onExit = jest.fn();
    const shutdown = createShutdownHandler(mockServer, { onExit });

    await shutdown('SIGTERM');
    await shutdown('SIGINT'); // second call should be a no-op

    expect(mockServer.close).toHaveBeenCalledTimes(1);
    expect(connA.close).toHaveBeenCalledTimes(1);
    expect(disconnectMasterSpy).toHaveBeenCalledTimes(1);
    expect(tenantConnections.size).toBe(0);
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(onExit).toHaveBeenCalledWith(0);
  });
});

const { getSubdomain, normalizeHost } = require('../utils/getSubdomain');

describe('normalizeHost', () => {
  test('lowercases, trims, and strips port and trailing dot', () => {
    expect(normalizeHost('  Company-A.Localhost:5000.  ')).toBe('company-a.localhost');
  });

  test('strips protocol and path if provided', () => {
    expect(normalizeHost('https://Company-A.lvh.me:5173/login')).toBe('company-a.lvh.me');
  });

  test('extracts bracketed IPv6 address', () => {
    expect(normalizeHost('[::1]:5000')).toBe('::1');
  });

  test('returns empty string for non-string inputs', () => {
    expect(normalizeHost(null)).toBe('');
    expect(normalizeHost(undefined)).toBe('');
    expect(normalizeHost('')).toBe('');
  });
});

describe('getSubdomain', () => {
  const originalBaseDomain = process.env.BASE_DOMAIN;

  beforeEach(() => {
    delete process.env.BASE_DOMAIN;
  });

  afterAll(() => {
    if (originalBaseDomain !== undefined) {
      process.env.BASE_DOMAIN = originalBaseDomain;
    } else {
      delete process.env.BASE_DOMAIN;
    }
  });

  describe('localhost and lvh.me handling', () => {
    test('extracts subdomain from localhost hosts', () => {
      expect(getSubdomain('company-a.localhost')).toBe('company-a');
      expect(getSubdomain('COMPANY-B.LOCALHOST')).toBe('company-b');
      expect(getSubdomain('company-a.localhost:5000')).toBe('company-a');
    });

    test('extracts subdomain from lvh.me hosts', () => {
      expect(getSubdomain('company-a.lvh.me')).toBe('company-a');
      expect(getSubdomain('company-b.lvh.me:5173')).toBe('company-b');
    });

    test('returns null for bare localhost and lvh.me', () => {
      expect(getSubdomain('localhost')).toBeNull();
      expect(getSubdomain('localhost:5000')).toBeNull();
      expect(getSubdomain('lvh.me')).toBeNull();
      expect(getSubdomain('lvh.me:5173')).toBeNull();
    });
  });

  describe('BASE_DOMAIN handling', () => {
    test('extracts subdomain using process.env.BASE_DOMAIN', () => {
      process.env.BASE_DOMAIN = 'tenantos.com';
      expect(getSubdomain('company-a.tenantos.com')).toBe('company-a');
      expect(getSubdomain('company-b.tenantos.com:443')).toBe('company-b');
      expect(getSubdomain('tenantos.com')).toBeNull();
    });

    test('supports explicit baseDomain argument and multi-label base domains', () => {
      expect(getSubdomain('acme.app.tenantos.io', 'app.tenantos.io')).toBe('acme');
      expect(getSubdomain('app.tenantos.io', 'app.tenantos.io')).toBeNull();
    });

    test('still handles localhost and lvh.me when BASE_DOMAIN is set to production domain', () => {
      process.env.BASE_DOMAIN = 'tenantos.com';
      expect(getSubdomain('company-a.localhost')).toBe('company-a');
      expect(getSubdomain('company-b.lvh.me')).toBe('company-b');
    });

    test('returns null for unrelated domains when BASE_DOMAIN is configured', () => {
      process.env.BASE_DOMAIN = 'tenantos.com';
      expect(getSubdomain('company-a.otherdomain.com')).toBeNull();
    });

    test('falls back to >= 3 labels when BASE_DOMAIN is unset', () => {
      expect(getSubdomain('company-a.example.com')).toBe('company-a');
      expect(getSubdomain('example.com')).toBeNull();
    });
  });

  describe('www ignoring', () => {
    test('returns null for www on localhost, lvh.me, and BASE_DOMAIN', () => {
      process.env.BASE_DOMAIN = 'tenantos.com';
      expect(getSubdomain('www.localhost')).toBeNull();
      expect(getSubdomain('www.lvh.me')).toBeNull();
      expect(getSubdomain('www.tenantos.com')).toBeNull();
      expect(getSubdomain('www')).toBeNull();
      expect(getSubdomain('www.www.localhost')).toBeNull();
    });

    test('returns null for www.example.com when BASE_DOMAIN is unset', () => {
      expect(getSubdomain('www.example.com')).toBeNull();
    });

    test('strips leading www. before tenant subdomain', () => {
      process.env.BASE_DOMAIN = 'tenantos.com';
      expect(getSubdomain('www.company-a.tenantos.com')).toBe('company-a');
      expect(getSubdomain('www.company-b.localhost')).toBe('company-b');
    });
  });

  describe('Express req objects and edge cases', () => {
    test('reads hostname or Host header from an Express request-like object', () => {
      expect(getSubdomain({ hostname: 'company-a.localhost' })).toBe('company-a');
      expect(getSubdomain({ headers: { host: 'company-b.lvh.me:5173' } })).toBe('company-b');
      expect(getSubdomain({ get: (name) => (name === 'host' ? 'acme.localhost:5000' : null) })).toBe('acme');
    });

    test('returns null for missing, empty, IP, or malformed hosts', () => {
      expect(getSubdomain(undefined)).toBeNull();
      expect(getSubdomain(null)).toBeNull();
      expect(getSubdomain('')).toBeNull();
      expect(getSubdomain('   ')).toBeNull();
      expect(getSubdomain({})).toBeNull();
      expect(getSubdomain('127.0.0.1')).toBeNull();
      expect(getSubdomain('127.0.0.1:5000')).toBeNull();
      expect(getSubdomain('::1')).toBeNull();
      expect(getSubdomain('[::1]:5000')).toBeNull();
      expect(getSubdomain('.localhost')).toBeNull();
      expect(getSubdomain('..localhost')).toBeNull();
    });
  });
});

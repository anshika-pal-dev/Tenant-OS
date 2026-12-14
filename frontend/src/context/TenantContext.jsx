import { createContext, useContext, useMemo } from 'react';

const TenantContext = createContext(null);

function cleanDomain(value = '') {
  return value.toLowerCase().trim().replace(/^https?:\/\//, '').replace(/^\./, '').split('/')[0].split(':')[0];
}

function displayName(slug) {
  if (!slug || slug === 'demo') return 'TenantOS';
  return slug.replace(/[-_]/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function resolveTenant(
  hostname = window.location.hostname,
  configuredRoot = import.meta.env.VITE_ROOT_DOMAIN || import.meta.env.VITE_BASE_DOMAIN
) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '').split(':')[0];
  const rootDomain = cleanDomain(configuredRoot || (host === 'lvh.me' || host.endsWith('.lvh.me') ? 'lvh.me' : ''));

  if (!host || host === 'localhost' || host === '127.0.0.1' || host === '::1') {
    return { slug: 'demo', name: 'TenantOS', hostname: host || 'localhost', isTenant: false };
  }

  if (host.endsWith('.localhost')) {
    const slug = host.slice(0, -'.localhost'.length).split('.')[0];
    return { slug, name: displayName(slug), hostname: host, isTenant: Boolean(slug) };
  }

  if (rootDomain && (host === rootDomain || host === `www.${rootDomain}`)) {
    return { slug: 'demo', name: 'TenantOS', hostname: host, isTenant: false };
  }

  if (rootDomain && host.endsWith(`.${rootDomain}`)) {
    const tenantPrefix = host.slice(0, -(rootDomain.length + 1));
    const slug = tenantPrefix.split('.')[0];
    return { slug, name: displayName(slug), hostname: host, isTenant: Boolean(slug) };
  }

  if (!rootDomain) {
    const labels = host.split('.');
    if (labels.length > 2 && labels[0] !== 'www') {
      return { slug: labels[0], name: displayName(labels[0]), hostname: host, isTenant: true };
    }
  }

  return { slug: 'demo', name: 'TenantOS', hostname: host, isTenant: false };
}

export function TenantProvider({ children }) {
  const tenant = resolveTenant();
  const value = useMemo(() => ({ tenant }), [tenant.slug, tenant.name, tenant.hostname, tenant.isTenant]);
  return <TenantContext.Provider value={value}>{children}</TenantContext.Provider>;
}

export function useTenant() {
  const context = useContext(TenantContext);
  if (!context) throw new Error('useTenant must be used inside TenantProvider');
  return context.tenant;
}

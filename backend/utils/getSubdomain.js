const IPV4_REGEX = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const SUBDOMAIN_CHARS_REGEX = /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/;

/**
 * Strips protocol, port, IPv6 brackets, trailing dot, and whitespace, then lowercases.
 *
 * @param {string} rawHost
 * @returns {string}
 */
function normalizeHost(rawHost) {
  if (typeof rawHost !== 'string') {
    return '';
  }

  let value = rawHost.trim().toLowerCase();
  if (!value) {
    return '';
  }

  value = value.replace(/^https?:\/\//, '');
  value = value.split('/')[0];

  // Handle bracketed IPv6 ([::1]:5000) or single host:port suffixes
  if (value.startsWith('[')) {
    const closingIdx = value.indexOf(']');
    if (closingIdx !== -1) {
      value = value.slice(1, closingIdx);
    }
  } else if (value.includes(':') && value.indexOf(':') === value.lastIndexOf(':')) {
    value = value.split(':')[0];
  }

  return value.replace(/\.+$/, '');
}

/**
 * Checks whether a normalized host string is an IPv4 or IPv6 literal.
 *
 * @param {string} host
 * @returns {boolean}
 */
function isIpAddress(host) {
  if (!host) {
    return false;
  }
  return IPV4_REGEX.test(host) || host.includes(':');
}

/**
 * Validates and normalizes an extracted subdomain candidate.
 *
 * @param {string} sub
 * @returns {string|null}
 */
function cleanSubdomain(sub) {
  if (!sub || typeof sub !== 'string') {
    return null;
  }

  const trimmed = sub.trim().toLowerCase();
  if (!trimmed || trimmed === 'www' || trimmed.includes('..')) {
    return null;
  }

  if (!SUBDOMAIN_CHARS_REGEX.test(trimmed)) {
    return null;
  }

  return trimmed;
}

/**
 * Extracts the tenant subdomain from req.hostname, a Host header, or an Express req object.
 * Supports BASE_DOMAIN, localhost, and lvh.me while ignoring www and bare apex/IP hosts.
 *
 * @param {string|import('express').Request} hostOrReq - Hostname, Host header, or Express req
 * @param {string} [baseDomain=process.env.BASE_DOMAIN] - Configured base domain
 * @returns {string|null} Tenant subdomain slug or null if none is present
 */
function getSubdomain(hostOrReq, baseDomain = process.env.BASE_DOMAIN) {
  let rawHost = hostOrReq;
  if (hostOrReq && typeof hostOrReq === 'object') {
    rawHost =
      hostOrReq.hostname ||
      (typeof hostOrReq.get === 'function' ? hostOrReq.get('host') : null) ||
      hostOrReq.headers?.host ||
      '';
  }

  let host = normalizeHost(rawHost);
  if (!host || isIpAddress(host)) {
    return null;
  }

  const normalizedBase = normalizeHost(baseDomain);

  if (normalizedBase && host === normalizedBase) {
    return null;
  }

  if (host === 'www') {
    return null;
  }

  if (host.startsWith('www.')) {
    host = host.slice(4);
  }

  if (!host || (normalizedBase && host === normalizedBase)) {
    return null;
  }

  if (normalizedBase && host.endsWith(`.${normalizedBase}`)) {
    const sub = host.slice(0, -(normalizedBase.length + 1));
    return cleanSubdomain(sub);
  }

  for (const localBase of ['localhost', 'lvh.me']) {
    if (host === localBase) {
      return null;
    }
    if (host.endsWith(`.${localBase}`)) {
      const sub = host.slice(0, -(localBase.length + 1));
      return cleanSubdomain(sub);
    }
  }

  // Fallback when BASE_DOMAIN is unset and a non-local domain has >= 3 labels
  if (!normalizedBase) {
    const parts = host.split('.');
    if (parts.length >= 3) {
      const sub = parts.slice(0, -2).join('.');
      return cleanSubdomain(sub);
    }
  }

  return null;
}

module.exports = {
  getSubdomain,
  normalizeHost,
};

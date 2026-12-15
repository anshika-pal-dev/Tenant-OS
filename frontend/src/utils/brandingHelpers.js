import { DEFAULT_BRANDING } from '../theme/brandingTheme';

const HEX_COLOR_RE = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;

export function isValidHexColor(value) {
  return typeof value === 'string' && HEX_COLOR_RE.test(value.trim());
}

export function isValidLogoUrl(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return true; // Optional logo URL
  try {
    const parsed = new URL(trimmed, window.location.origin);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateBrandingInput({ appName, logoUrl, primaryColor, secondaryColor }) {
  const cleanName = typeof appName === 'string' ? appName.trim() : '';
  if (!cleanName) {
    return 'Application name is required.';
  }
  if (cleanName.length > 80) {
    return 'Application name must be 80 characters or fewer.';
  }
  if (!isValidLogoUrl(logoUrl)) {
    return 'Logo URL must start with http:// or https://.';
  }
  if (!isValidHexColor(primaryColor)) {
    return 'Primary color must be a valid hex code (such as #2563EB).';
  }
  if (!isValidHexColor(secondaryColor)) {
    return 'Secondary color must be a valid hex code (such as #0F172A).';
  }
  return null;
}

export function normalizeBrandingPayload(raw = {}, fallback = DEFAULT_BRANDING) {
  const source = raw && typeof raw === 'object' && raw.branding ? raw.branding : raw;
  return {
    appName:
      typeof source?.appName === 'string' && source.appName.trim()
        ? source.appName.trim()
        : fallback.appName,
    logoUrl:
      typeof source?.logoUrl === 'string' ? source.logoUrl.trim() : fallback.logoUrl,
    primaryColor: isValidHexColor(source?.primaryColor)
      ? source.primaryColor.trim()
      : fallback.primaryColor,
    secondaryColor: isValidHexColor(source?.secondaryColor)
      ? source.secondaryColor.trim()
      : fallback.secondaryColor,
  };
}

export function getDefaultBrandingReset() {
  return { ...DEFAULT_BRANDING };
}

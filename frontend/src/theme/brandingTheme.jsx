import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from 'react';
import { ThemeProvider } from 'styled-components';

export const DEFAULT_BRANDING = {
  appName: 'TenantOS',
  logoUrl: '',
  primaryColor: '#2563EB',
  secondaryColor: '#0F172A',
};

const HEX_COLOR_RE = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;

function sanitizeHex(color, fallback) {
  if (typeof color !== 'string') return fallback;
  const trimmed = color.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed : fallback;
}

function sanitizeLogoUrl(url) {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed, window.location.origin);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return '';
  } catch {
    return '';
  }
}

export function buildTheme(branding = {}) {
  const primaryColor = sanitizeHex(branding.primaryColor, DEFAULT_BRANDING.primaryColor);
  const secondaryColor = sanitizeHex(branding.secondaryColor, DEFAULT_BRANDING.secondaryColor);
  const logoUrl = sanitizeLogoUrl(branding.logoUrl);
  const appName =
    typeof branding.appName === 'string' && branding.appName.trim()
      ? branding.appName.trim()
      : DEFAULT_BRANDING.appName;

  return {
    appName,
    logoUrl,
    colors: {
      primary: primaryColor,
      secondary: secondaryColor,
      background: '#F8FAFC',
      surface: '#FFFFFF',
      text: '#0F172A',
      mutedText: '#475569',
      border: '#CBD5E1',
      buttonText: '#FFFFFF',
      errorBg: '#FEF2F2',
      errorText: '#B91C1C',
      errorBorder: '#FCA5A5',
    },
    radii: {
      sm: '6px',
      md: '10px',
    },
    spacing: {
      xs: '6px',
      sm: '12px',
      md: '16px',
      lg: '24px',
      xl: '32px',
    },
  };
}

const BrandingContext = createContext({
  branding: DEFAULT_BRANDING,
  loadingBranding: true,
  brandingError: null,
  refreshBranding: async () => {},
});

export function BrandingThemeProvider({ children }) {
  const [branding, setBranding] = useState(DEFAULT_BRANDING);
  const [loadingBranding, setLoadingBranding] = useState(true);
  const [brandingError, setBrandingError] = useState(null);

  const fetchBranding = useCallback(async () => {
    setLoadingBranding(true);
    setBrandingError(null);
    try {
      const response = await fetch('/api/tenant/branding', {
        method: 'GET',
        headers: { Accept: 'application/json' },
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error(`Branding request failed with status ${response.status}`);
      }

      const payload = await response.json();
      const raw = payload && typeof payload === 'object' && payload.branding ? payload.branding : payload;

      setBranding((prev) => ({
        appName:
          typeof raw?.appName === 'string' && raw.appName.trim()
            ? raw.appName.trim()
            : prev.appName,
        logoUrl:
          raw?.logoUrl !== undefined ? sanitizeLogoUrl(raw.logoUrl) : prev.logoUrl,
        primaryColor:
          raw?.primaryColor !== undefined
            ? sanitizeHex(raw.primaryColor, prev.primaryColor)
            : prev.primaryColor,
        secondaryColor:
          raw?.secondaryColor !== undefined
            ? sanitizeHex(raw.secondaryColor, prev.secondaryColor)
            : prev.secondaryColor,
      }));
    } catch (err) {
      setBrandingError(err instanceof Error ? err.message : 'Unable to load tenant branding');
    } finally {
      setLoadingBranding(false);
    }
  }, []);

  useEffect(() => {
    fetchBranding();
  }, [fetchBranding]);

  const theme = useMemo(() => buildTheme(branding), [branding]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const rootStyle = document.documentElement?.style;
    if (!rootStyle) return;
    rootStyle.setProperty('--primary', theme.colors.primary);
    rootStyle.setProperty('--secondary', theme.colors.secondary);
  }, [theme.colors.primary, theme.colors.secondary]);

  const contextValue = useMemo(
    () => ({
      branding,
      loadingBranding,
      brandingError,
      refreshBranding: fetchBranding,
    }),
    [branding, loadingBranding, brandingError, fetchBranding]
  );

  return React.createElement(
    BrandingContext.Provider,
    { value: contextValue },
    React.createElement(ThemeProvider, { theme }, children)
  );
}

export function useBranding() {
  return useContext(BrandingContext);
}

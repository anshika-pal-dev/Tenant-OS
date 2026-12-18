import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import styled from 'styled-components';
import AppShell from './components/AppShell';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider, useAuth } from './context/AuthContext';
import { TenantProvider, useTenant } from './context/TenantContext';
import BrandingSettingsPage from './components/BrandingSettingsPage';
import DashboardPage from './pages/DashboardPage';
import LoginPage from './pages/LoginPage';
import NotFoundPage from './pages/NotFoundPage';
import { BrandingThemeProvider, useBranding } from './theme/brandingTheme';
import './styles.css';

const WelcomePanel = styled.section`
  max-width: 760px;
  padding: clamp(28px, 6vw, 64px);
  border: 1px solid #e7ece8;
  border-radius: 18px;
  background: linear-gradient(135deg, #ffffff, #edf4ef);
  h1 { margin: 0; color: ${({ theme }) => theme?.colors?.secondary || '#26382e'}; font: 800 clamp(32px, 5vw, 54px)/1.08 Manrope, sans-serif; letter-spacing: -.05em; }
  p { max-width: 470px; color: #77847b; font-size: 14px; line-height: 1.7; }
`;

function WelcomePage() {
  const tenant = useTenant();
  const { branding } = useBranding();
  const { isAuthenticated } = useAuth();
  const displayName =
    (branding?.appName && branding.appName !== 'TenantOS' ? branding.appName : tenant.name) || 'TenantOS';

  return (
    <AppShell>
      <WelcomePanel>
        {branding?.logoUrl ? (
          <img
            src={branding.logoUrl}
            alt={`${displayName} logo`}
            style={{ maxHeight: '44px', maxWidth: '180px', objectFit: 'contain', marginBottom: '12px' }}
          />
        ) : null}
        <p className="eyebrow">{tenant.isTenant || displayName !== 'TenantOS' ? `${displayName.toUpperCase()} WORKSPACE` : 'TENANTOS WORKSPACE'}</p>
        <h1>{tenant.isTenant || displayName !== 'TenantOS' ? `Welcome to ${displayName}.` : 'A clear place for your team to work.'}</h1>
        <p>Sign in to continue to your {displayName !== 'TenantOS' ? `${displayName} ` : ''}tenant workspace.</p>
        <Link
          className="button button-primary"
          to={isAuthenticated ? '/dashboard' : '/login'}
          style={branding?.primaryColor ? { backgroundColor: branding.primaryColor, borderColor: branding.primaryColor } : undefined}
        >
          {isAuthenticated ? 'Open dashboard' : 'Sign in'}
        </Link>
      </WelcomePanel>
    </AppShell>
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<WelcomePage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <DashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings/branding"
        element={
          <ProtectedRoute>
            <BrandingSettingsPage />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export default function App() {
  return (
    <TenantProvider>
      <BrandingThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </BrandingThemeProvider>
    </TenantProvider>
  );
}
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import AppShell from '../components/AppShell';
import Icon from '../components/Icons';
import { useAuth } from '../context/AuthContext';
import { useTenant } from '../context/TenantContext';
import { useBranding } from '../theme/brandingTheme';
import api from '../services/api';

const DashboardGrid = styled.section`
  display: grid;
  gap: 20px;
`;

const HeaderCard = styled.div`
  padding: clamp(24px, 4vw, 36px);
  border: 1px solid ${({ theme }) => `color-mix(in srgb, ${theme?.colors?.primary || '#2563eb'}, #e2e8f0 74%)`};
  border-top: 4px solid ${({ theme }) => theme?.colors?.primary || '#2563eb'};
  border-radius: 18px;
  background: ${({ theme }) =>
    `linear-gradient(135deg, #ffffff 0%, color-mix(in srgb, ${theme?.colors?.primary || '#2563eb'}, #ffffff 90%) 100%)`};
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  h1 {
    margin: 0 0 8px;
    color: ${({ theme }) => theme?.colors?.secondary || '#0f172a'};
    font: 800 clamp(26px, 4vw, 38px) / 1.15 Manrope, sans-serif;
    letter-spacing: -0.04em;
  }
  p {
    margin: 0;
    color: #475569;
    font-size: 14px;
  }
`;

const EyebrowAccent = styled.p`
  margin: 0 0 10px;
  color: ${({ theme }) => theme?.colors?.primary || '#2563eb'} !important;
  font-size: 11px !important;
  letter-spacing: 0.13em;
  font-weight: 700;
`;

const HeaderActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
`;

const ThemeMetaRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 14px;
`;

const ColorPill = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid #e2e8f0;
  background: #ffffff;
  color: #334155;
  font-size: 12px;
  font-weight: 600;
`;

const SwatchDot = styled.span`
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: ${({ $color }) => $color || '#2563eb'};
  border: 1px solid rgba(15, 23, 42, 0.15);
`;

const InfoRow = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 16px;
`;

const InfoCard = styled.div`
  padding: 20px;
  border: 1px solid ${({ theme }) => `color-mix(in srgb, ${theme?.colors?.primary || '#2563eb'}, #e2e8f0 82%)`};
  border-top: 3px solid
    ${({ $accent, theme }) =>
      $accent === 'secondary'
        ? theme?.colors?.secondary || '#0f172a'
        : theme?.colors?.primary || '#2563eb'};
  border-radius: 14px;
  background: #ffffff;
  h3 {
    margin: 0 0 12px;
    color: ${({ theme }) => theme?.colors?.secondary || '#0f172a'};
    font: 700 15px Manrope, sans-serif;
  }
  dl {
    margin: 0;
    display: grid;
    gap: 8px;
    font-size: 13px;
  }
  dt {
    color: #64748b;
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  dd {
    margin: 2px 0 0;
    color: #0f172a;
    font-weight: 600;
    word-break: break-word;
  }
`;

export default function DashboardPage() {
  const { user, logout } = useAuth();
  const tenant = useTenant();
  const { branding } = useBranding();
  const navigate = useNavigate();
  const [verifiedUser, setVerifiedUser] = useState(null);
  const [apiStatus, setApiStatus] = useState('');

  const brandName =
    (branding?.appName && branding.appName !== 'TenantOS' ? branding.appName : tenant.name) || 'TenantOS';
  const primaryColor = branding?.primaryColor || '#2563eb';
  const secondaryColor = branding?.secondaryColor || '#0f172a';

  useEffect(() => {
    let cancelled = false;
    api
      .get('/me')
      .then((res) => {
        if (!cancelled) {
          setVerifiedUser(res.data?.user || null);
          setApiStatus('Session verified with GET /api/me');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setApiStatus('Session active locally (backend DB/API unavailable)');
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <AppShell>
      <DashboardGrid>
        <HeaderCard>
          <div>
            {branding?.logoUrl ? (
              <img
                src={branding.logoUrl}
                alt={`${brandName} logo`}
                style={{ maxHeight: '40px', maxWidth: '160px', objectFit: 'contain', marginBottom: '10px' }}
              />
            ) : null}
            <EyebrowAccent>
              {tenant.isTenant || brandName !== 'TenantOS' ? `${brandName.toUpperCase()} DASHBOARD` : 'TENANTOS DASHBOARD'}
            </EyebrowAccent>
            <h1>Welcome back{user?.email ? `, ${user.email}` : ''}.</h1>
            <p>You are signed in to the {brandName} workspace.</p>
            <ThemeMetaRow>
              <ColorPill>
                <SwatchDot $color={primaryColor} />
                Primary: {primaryColor}
              </ColorPill>
              <ColorPill>
                <SwatchDot $color={secondaryColor} />
                Secondary: {secondaryColor}
              </ColorPill>
            </ThemeMetaRow>
          </div>
          <HeaderActions>
            <Link
              to="/settings/branding"
              className="button button-outline"
              style={{ color: primaryColor, borderColor: primaryColor }}
            >
              Customize Branding
            </Link>
            <button
              type="button"
              className="button button-primary"
              onClick={handleLogout}
              style={{ backgroundColor: primaryColor, borderColor: primaryColor }}
            >
              Sign out <Icon name="arrow" size={16} />
            </button>
          </HeaderActions>
        </HeaderCard>

        <InfoRow>
          <InfoCard>
            <h3>Tenant Context</h3>
            <dl>
              <div>
                <dt>Workspace Name</dt>
                <dd>{brandName}</dd>
              </div>
              <div>
                <dt>Subdomain Slug</dt>
                <dd>{tenant.slug}</dd>
              </div>
              <div>
                <dt>Host</dt>
                <dd>{tenant.hostname}</dd>
              </div>
            </dl>
          </InfoCard>

          <InfoCard $accent="secondary">
            <h3>Authenticated Session</h3>
            <dl>
              <div>
                <dt>Email</dt>
                <dd>{user?.email || '—'}</dd>
              </div>
              <div>
                <dt>Tenant ID</dt>
                <dd>{verifiedUser?.tenantId || user?.tenantId || '—'}</dd>
              </div>
              <div>
                <dt>Verification</dt>
                <dd>{apiStatus || 'Checking session...'}</dd>
              </div>
            </dl>
          </InfoCard>
        </InfoRow>
      </DashboardGrid>
    </AppShell>
  );
}

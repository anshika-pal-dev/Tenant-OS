import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import AppShell from '../components/AppShell';
import Icon from '../components/Icons';
import { useAuth } from '../context/AuthContext';
import { useTenant } from '../context/TenantContext';
import api from '../services/api';

const DashboardGrid = styled.section`
  display: grid;
  gap: 20px;
`;

const HeaderCard = styled.div`
  padding: clamp(24px, 4vw, 36px);
  border: 1px solid #e7ece8;
  border-radius: 18px;
  background: linear-gradient(135deg, #ffffff, #edf4ef);
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  h1 {
    margin: 0 0 8px;
    color: #26382e;
    font: 800 clamp(26px, 4vw, 38px) / 1.15 Manrope, sans-serif;
    letter-spacing: -0.04em;
  }
  p {
    margin: 0;
    color: #65736b;
    font-size: 14px;
  }
`;

const InfoRow = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 16px;
`;

const InfoCard = styled.div`
  padding: 20px;
  border: 1px solid #e7ece8;
  border-radius: 14px;
  background: #ffffff;
  h3 {
    margin: 0 0 12px;
    color: #26382e;
    font: 700 15px Manrope, sans-serif;
  }
  dl {
    margin: 0;
    display: grid;
    gap: 8px;
    font-size: 13px;
  }
  dt {
    color: #839088;
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  dd {
    margin: 2px 0 0;
    color: #203027;
    font-weight: 600;
    word-break: break-word;
  }
`;

export default function DashboardPage() {
  const { user, logout } = useAuth();
  const tenant = useTenant();
  const navigate = useNavigate();
  const [verifiedUser, setVerifiedUser] = useState(null);
  const [apiStatus, setApiStatus] = useState('');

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
            <p className="eyebrow">{tenant.isTenant ? `${tenant.name.toUpperCase()} DASHBOARD` : 'TENANTOS DASHBOARD'}</p>
            <h1>Welcome back{user?.email ? `, ${user.email}` : ''}.</h1>
            <p>You are signed in to the {tenant.name} workspace.</p>
          </div>
          <button type="button" className="button button-primary" onClick={handleLogout}>
            Sign out <Icon name="arrow" size={16} />
          </button>
        </HeaderCard>

        <InfoRow>
          <InfoCard>
            <h3>Tenant Context</h3>
            <dl>
              <div>
                <dt>Workspace Name</dt>
                <dd>{tenant.name}</dd>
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

          <InfoCard>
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

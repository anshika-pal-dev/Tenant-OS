import { NavLink, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTenant } from '../context/TenantContext';
import { useBranding } from '../theme/brandingTheme';
import Icon from './Icons';

export default function Sidebar({ open, onClose }) {
  const tenant = useTenant();
  const { branding } = useBranding();
  const { isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  const brandName =
    (branding?.appName && branding.appName !== 'TenantOS' ? branding.appName : tenant.name) || 'TenantOS';
  const logoUrl = branding?.logoUrl || '';
  const primaryColor = branding?.primaryColor || undefined;

  function handleLogout() {
    logout();
    onClose?.();
    navigate('/login', { replace: true });
  }

  return (
    <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
      <div className="brand-lockup">
        {logoUrl ? (
          <img
            src={logoUrl}
            alt={`${brandName} logo`}
            style={{ maxHeight: '32px', maxWidth: '32px', objectFit: 'contain', borderRadius: '6px' }}
          />
        ) : (
          <div className="brand-mark"><Icon name="building" size={21} /></div>
        )}
        <div><strong>{brandName}</strong><span>WORKSPACE</span></div>
        <button className="icon-button sidebar-close" aria-label="Close navigation" onClick={onClose}><Icon name="close" /></button>
      </div>
      <div className="workspace-switcher"><div className="workspace-avatar">{brandName.slice(0, 1)}</div><div className="workspace-details"><strong>{brandName} workspace</strong><span>{tenant.isTenant ? tenant.hostname : 'Local workspace'}</span></div></div>
      <p className="nav-label">GENERAL</p>
      <nav className="side-nav" aria-label="Main navigation">
        <NavLink end to="/" onClick={onClose}><Icon name="grid" /><span>Welcome</span></NavLink>
        <NavLink to="/dashboard" onClick={onClose}><Icon name="shield" /><span>Dashboard</span></NavLink>
        {isAuthenticated && (
          <NavLink to="/settings/branding" onClick={onClose}><Icon name="building" /><span>Branding</span></NavLink>
        )}
        {!isAuthenticated && (
          <NavLink to="/login" onClick={onClose}><Icon name="users" /><span>Sign in</span></NavLink>
        )}
      </nav>
      <div className="sidebar-bottom">
        <div className="help-card"><div className="help-card-mark">?</div><div><strong>{brandName}</strong><p>A workspace for your team.</p></div></div>
        {isAuthenticated ? (
          <button
            type="button"
            className="sidebar-cta sidebar-cta-btn"
            onClick={handleLogout}
            style={
              primaryColor
                ? { backgroundColor: primaryColor, borderColor: primaryColor, color: '#ffffff' }
                : undefined
            }
          >
            Sign out <Icon name="arrow" size={15} />
          </button>
        ) : (
          <Link
            to="/login"
            className="sidebar-cta"
            onClick={onClose}
            style={
              primaryColor
                ? { backgroundColor: primaryColor, borderColor: primaryColor, color: '#ffffff' }
                : undefined
            }
          >
            Continue to sign in <Icon name="arrow" size={15} />
          </Link>
        )}
      </div>
    </aside>
  );
}
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTenant } from '../context/TenantContext';
import { useBranding } from '../theme/brandingTheme';
import Icon from './Icons';

export default function Navbar({ onOpenMenu }) {
  const tenant = useTenant();
  const { branding } = useBranding();
  const { isAuthenticated, user, logout } = useAuth();
  const navigate = useNavigate();

  const brandName = branding?.appName || 'TenantOS';
  const workspaceName =
    (branding?.appName && branding.appName !== 'TenantOS' ? branding.appName : tenant.name) || 'TenantOS';

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <header className="topbar">
      <button className="icon-button mobile-menu" aria-label="Open navigation" onClick={onOpenMenu}><Icon name="menu" /></button>
      <div className="breadcrumbs"><span>{brandName}</span><Icon name="chevron" size={15} /><strong>{workspaceName} workspace</strong></div>
      {isAuthenticated ? (
        <div className="topbar-actions">
          <span className="topbar-user">{user?.email}</span>
          <button type="button" className="text-button topbar-signin" onClick={handleLogout}>
            Sign out <Icon name="arrow" size={15} />
          </button>
        </div>
      ) : (
        <Link className="topbar-signin" to="/login">Sign in <Icon name="arrow" size={15} /></Link>
      )}
    </header>
  );
}
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTenant } from '../context/TenantContext';
import Icon from './Icons';

export default function Sidebar({ open, onClose }) {
  const tenant = useTenant();
  const { isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    onClose?.();
    navigate('/login', { replace: true });
  }

  return (
    <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
      <div className="brand-lockup">
        <div className="brand-mark"><Icon name="building" size={21} /></div>
        <div><strong>TenantOS</strong><span>WORKSPACE</span></div>
        <button className="icon-button sidebar-close" aria-label="Close navigation" onClick={onClose}><Icon name="close" /></button>
      </div>
      <div className="workspace-switcher"><div className="workspace-avatar">{tenant.name.slice(0, 1)}</div><div className="workspace-details"><strong>{tenant.name} workspace</strong><span>{tenant.isTenant ? tenant.hostname : 'Local workspace'}</span></div></div>
      <p className="nav-label">GENERAL</p>
      <nav className="side-nav" aria-label="Main navigation">
        <NavLink end to="/" onClick={onClose}><Icon name="grid" /><span>Welcome</span></NavLink>
        <NavLink to="/dashboard" onClick={onClose}><Icon name="shield" /><span>Dashboard</span></NavLink>
        {!isAuthenticated && (
          <NavLink to="/login" onClick={onClose}><Icon name="users" /><span>Sign in</span></NavLink>
        )}
      </nav>
      <div className="sidebar-bottom">
        <div className="help-card"><div className="help-card-mark">?</div><div><strong>TenantOS</strong><p>A workspace for your team.</p></div></div>
        {isAuthenticated ? (
          <button type="button" className="sidebar-cta sidebar-cta-btn" onClick={handleLogout}>
            Sign out <Icon name="arrow" size={15} />
          </button>
        ) : (
          <Link to="/login" className="sidebar-cta" onClick={onClose}>Continue to sign in <Icon name="arrow" size={15} /></Link>
        )}
      </div>
    </aside>
  );
}

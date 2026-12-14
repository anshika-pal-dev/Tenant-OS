import { Link } from 'react-router-dom';
import { useTenant } from '../context/TenantContext';
import Icon from './Icons';

export default function Navbar({ onOpenMenu }) {
  const tenant = useTenant();
  return (
    <header className="topbar">
      <button className="icon-button mobile-menu" aria-label="Open navigation" onClick={onOpenMenu}><Icon name="menu" /></button>
      <div className="breadcrumbs"><span>TenantOS</span><Icon name="chevron" size={15} /><strong>{tenant.name} workspace</strong></div>
      <Link className="topbar-signin" to="/login">Sign in <Icon name="arrow" size={15} /></Link>
    </header>
  );
}

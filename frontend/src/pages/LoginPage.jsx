import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTenant } from '../context/TenantContext';
import Icon from '../components/Icons';

export default function LoginPage() {
  const [notice, setNotice] = useState('');
  const tenant = useTenant();

  function handleSubmit(event) {
    event.preventDefault();
    setNotice('The form is valid. Authentication will be connected in a later step.');
  }

  return (
    <main className="login-page">
      <section className="login-story">
        <Link className="login-brand" to="/">
          <div className="brand-mark"><Icon name="building" size={21} /></div><strong>TenantOS</strong>
        </Link>
        <div className="story-copy">
          <p className="eyebrow">YOUR WORKSPACE, IN SYNC</p>
          <h1>A calmer way to manage your team.</h1>
          <p>One secure place for your people and tenant workspace.</p>
          <div className="story-note"><span className="story-note-icon"><Icon name="shield" size={18} /></span><span><strong>Welcome to {tenant.name}</strong><small>Sign in to continue to your workspace.</small></span></div>
        </div>
        <div className="story-footer"><span>© {new Date().getFullYear()} TenantOS</span><span>Workspace access</span></div>
        <div className="story-orb story-orb-one" /><div className="story-orb story-orb-two" />
      </section>
      <section className="login-panel">
        <div className="login-form-wrap">
          <Link className="mobile-login-brand" to="/"><div className="brand-mark"><Icon name="building" size={21} /></div><strong>TenantOS</strong></Link>
          <p className="eyebrow">WELCOME BACK</p>
          <h2>Sign in to your workspace</h2>
          <p className="login-intro">Enter your account details to continue.</p>
          <form className="login-form" onSubmit={handleSubmit}>
            <label htmlFor="email">Work email</label>
            <input id="email" name="email" type="email" autoComplete="username" placeholder="you@company.com" required />
            <div className="password-label"><label htmlFor="password">Password</label><button className="text-button" type="button" onClick={() => setNotice('Ask your workspace administrator to reset your password.')}>Forgot password?</button></div>
            <input id="password" name="password" type="password" autoComplete="current-password" placeholder="Enter your password" required />
            {notice && <p className="form-notice" role="status">{notice}</p>}
            <button className="button button-primary login-submit" type="submit">Continue <Icon name="arrow" size={17} /></button>
          </form>
          <p className="login-help">Need access? Contact your workspace administrator.</p>
          <div className="tenant-hint"><span className="secure-dot" />Signing in to <strong>{tenant.name}</strong></div>
        </div>
      </section>
    </main>
  );
}

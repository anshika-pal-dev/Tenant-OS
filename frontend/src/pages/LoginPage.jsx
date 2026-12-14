import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import Icon from '../components/Icons';
import { useAuth } from '../context/AuthContext';
import { useTenant } from '../context/TenantContext';
import api from '../services/api';
import { validateLoginForm } from '../utils/loginValidation';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [notice, setNotice] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const tenant = useTenant();
  const { isAuthenticated, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTarget = location.state?.from?.pathname || '/dashboard';

  if (isAuthenticated) {
    return <Navigate to={redirectTarget} replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setNotice('');
    setSubmitError('');

    const { isValid, errors, values } = validateLoginForm({ email, password });
    setFieldErrors(errors);

    if (!isValid) {
      return;
    }

    try {
      setIsSubmitting(true);
      const response = await api.post('/auth/login', values);
      const { token, user } = response.data || {};
      if (!token || !user) {
        throw new Error('Unexpected response from authentication server.');
      }
      login({ token, user });
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      const apiMessage =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        'Unable to sign in. Please try again.';
      setSubmitError(apiMessage);
    } finally {
      setIsSubmitting(false);
    }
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
          <div className="story-note">
            <span className="story-note-icon"><Icon name="shield" size={18} /></span>
            <span>
              <strong>Welcome to {tenant.name}</strong>
              <small>Sign in to continue to your workspace.</small>
            </span>
          </div>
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
          <form className="login-form" onSubmit={handleSubmit} noValidate>
            {submitError && <div className="form-error" role="alert" aria-live="polite">{submitError}</div>}

            <label htmlFor="email">Work email</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) {
                  setFieldErrors((prev) => ({ ...prev, email: '' }));
                }
              }}
              aria-invalid={Boolean(fieldErrors.email)}
            />
            {fieldErrors.email && <p className="field-error" role="alert">{fieldErrors.email}</p>}

            <div className="password-label">
              <label htmlFor="password">Password</label>
              <button
                className="text-button"
                type="button"
                onClick={() => setNotice('Ask your workspace administrator to reset your password.')}
              >
                Forgot password?
              </button>
            </div>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) {
                  setFieldErrors((prev) => ({ ...prev, password: '' }));
                }
              }}
              aria-invalid={Boolean(fieldErrors.password)}
            />
            {fieldErrors.password && <p className="field-error" role="alert">{fieldErrors.password}</p>}

            {notice && <p className="form-notice" role="status">{notice}</p>}
            <button className="button button-primary login-submit" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Signing in...' : 'Continue'} <Icon name="arrow" size={17} />
            </button>
          </form>
          <p className="login-help">Need access? Contact your workspace administrator.</p>
          <div className="tenant-hint"><span className="secure-dot" />Signing in to <strong>{tenant.name}</strong></div>
        </div>
      </section>
    </main>
  );
}

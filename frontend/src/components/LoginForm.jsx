import React, { useState } from 'react';
import { validateLoginForm } from '../utils/loginValidation';

export default function LoginForm({ tenantName = 'Workspace', onSubmit }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError('');

    const { isValid, errors, values } = validateLoginForm({ email, password });
    setFieldErrors(errors);

    if (!isValid || typeof onSubmit !== 'function') {
      return;
    }

    try {
      setIsSubmitting(true);
      await onSubmit(values);
    } catch (err) {
      setSubmitError(err?.response?.data?.message || err?.message || 'Unable to sign in. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <h2>Sign in to {tenantName}</h2>

      {submitError ? (
        <div role="alert" aria-live="polite">
          {submitError}
        </div>
      ) : null}

      <div>
        <label htmlFor="login-email">Email</label>
        <input
          id="login-email"
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (fieldErrors.email) {
              setFieldErrors((prev) => ({ ...prev, email: '' }));
            }
          }}
          aria-invalid={Boolean(fieldErrors.email)}
        />
        {fieldErrors.email ? <span role="alert">{fieldErrors.email}</span> : null}
      </div>

      <div>
        <label htmlFor="login-password">Password</label>
        <input
          id="login-password"
          name="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (fieldErrors.password) {
              setFieldErrors((prev) => ({ ...prev, password: '' }));
            }
          }}
          aria-invalid={Boolean(fieldErrors.password)}
        />
        {fieldErrors.password ? <span role="alert">{fieldErrors.password}</span> : null}
      </div>

      <button type="submit" disabled={isSubmitting}>
        {isSubmitting ? 'Signing in...' : 'Sign in'}
      </button>
    </form>
  );
}

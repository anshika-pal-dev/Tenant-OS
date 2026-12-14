const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateLoginForm({ email = '', password = '' } = {}) {
  const errors = {};
  const trimmedEmail = String(email).trim();
  const rawPassword = String(password);

  if (!trimmedEmail) {
    errors.email = 'Email is required.';
  } else if (!EMAIL_REGEX.test(trimmedEmail)) {
    errors.email = 'Please enter a valid email address.';
  }

  if (!rawPassword) {
    errors.password = 'Password is required.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    values: {
      email: trimmedEmail.toLowerCase(),
      password: rawPassword
    }
  };
}

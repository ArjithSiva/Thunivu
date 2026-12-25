import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiRequest, ApiRequestError } from '../lib/api.js';

export function VerifyPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const [state, setState] = useState<'loading' | 'ok' | 'error'>(token ? 'loading' : 'error');
  const [message, setMessage] = useState(
    token ? 'Verifying your email…' : 'Verification token is missing from the link.',
  );

  useEffect(() => {
    if (!token) return;
    apiRequest('/api/auth/verify', { method: 'POST', body: { token } })
      .then(() => {
        setState('ok');
        setMessage('Your email address is verified.');
      })
      .catch((err) => {
        setState('error');
        setMessage(
          err instanceof ApiRequestError
            ? err.message
            : 'Verification link is invalid or already used.',
        );
      });
  }, [token]);

  return (
    <div className="mx-auto w-full max-w-md px-4 py-12">
      <div className="rounded-2xl border border-line bg-surface p-6 text-center">
        <h1 className="text-xl font-bold text-teal-deep">Email verification</h1>
        <p
          className={
            state === 'error' ? 'mt-3 text-sm text-brick' : 'mt-3 text-sm text-ink-muted'
          }
        >
          {message}
        </p>
        <Link
          to="/login"
          className="mt-5 inline-flex min-h-11 items-center rounded-full bg-teal px-6 text-sm font-semibold text-on-teal"
        >
          Continue to sign in
        </Link>
      </div>
    </div>
  );
}

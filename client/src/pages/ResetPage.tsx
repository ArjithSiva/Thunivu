import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '../components/ui/Button.js';
import { Input } from '../components/ui/Input.js';
import { apiRequest, ApiRequestError } from '../lib/api.js';

export function ResetPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');

  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleRequest(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset/request', {
        method: 'POST',
        body: { email },
      });
      setMessage(res.message);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to send reset request.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirm(event: FormEvent) {
    event.preventDefault();
    if (!token) return;
    setError(null);
    setMessage(null);
    setSubmitting(true);
    try {
      await apiRequest('/api/auth/reset/confirm', {
        method: 'POST',
        body: { token, newPassword },
      });
      setMessage('Your password has been updated. You can sign in now.');
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to reset password.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-md px-4 py-8 sm:py-12">
      <h1 className="mb-2 text-2xl font-bold text-teal-deep">Reset password</h1>
      <p className="mb-6 text-sm text-ink-muted">
        {token
          ? 'Choose a new password for your account.'
          : 'Enter your college email and we will send you a reset link.'}
      </p>

      <form
        onSubmit={(e) => void (token ? handleConfirm(e) : handleRequest(e))}
        className="space-y-4 rounded-2xl border border-line bg-surface p-5"
      >
        {message && (
          <div className="rounded-xl border border-teal/50 bg-paper px-3.5 py-2.5 text-xs text-teal-deep">
            {message}
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-brick/50 bg-paper px-3.5 py-2.5 text-xs text-brick" role="alert">
            {error}
          </div>
        )}

        {token ? (
          <Input
            label="New password"
            type="password"
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />
        ) : (
          <Input
            label="College email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        )}

        <Button type="submit" fullWidth disabled={submitting}>
          {submitting ? 'Please wait…' : token ? 'Update password' : 'Send reset link'}
        </Button>

        <p className="text-center text-xs text-ink-muted">
          <Link to="/login" className="font-semibold text-teal-deep underline">
            Back to login
          </Link>
        </p>
      </form>
    </div>
  );
}

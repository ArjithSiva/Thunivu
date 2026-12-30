import { useState, type FormEvent } from 'react';
import { Download, ShieldCheck, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiRequest, ApiRequestError } from '../lib/api.js';
import { useAuth } from '../lib/auth.js';
import { revokeAllObjectUrls, registerObjectUrl, revokeObjectUrl } from '../lib/blobRegistry.js';
import { Button } from './ui/Button.js';
import { Input } from './ui/Input.js';

export function PrivacyPanel() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [exporting, setExporting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!user) return null;

  async function handleExport() {
    setError(null);
    setMessage(null);
    setExporting(true);
    try {
      const data = await apiRequest<unknown>('/api/auth/export-data');
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = registerObjectUrl(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'thunivu-my-data.json';
      a.click();
      window.setTimeout(() => revokeObjectUrl(url), 1000);
      setMessage('Your personal data export has downloaded.');
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Could not export your data.');
    } finally {
      setExporting(false);
    }
  }

  async function handleDeleteAccount(event: FormEvent) {
    event.preventDefault();
    if (!password) return;
    setError(null);
    setDeleting(true);
    try {
      await apiRequest('/api/auth/me', {
        method: 'DELETE',
        body: { password },
      });
      revokeAllObjectUrls();
      try {
        window.sessionStorage.clear();
      } catch {
        // ignore
      }
      await logout().catch(() => undefined);
      navigate('/');
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Could not delete your account.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section
      aria-labelledby="privacy-heading"
      className="space-y-4 rounded-2xl border border-line bg-surface p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="privacy-heading" className="inline-flex items-center gap-2 text-base font-bold text-teal-deep">
            <ShieldCheck className="h-4 w-4 text-teal" aria-hidden="true" />
            Privacy & Your Data
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            Download a JSON copy of only your own turns, vivas, word bank, Minutes Box summaries,
            and badge counts, or permanently delete your account.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void handleExport()} disabled={exporting}>
            <Download className="h-4 w-4" aria-hidden="true" />
            {exporting ? 'Preparing…' : 'Download my data'}
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setConfirmOpen((v) => !v);
              setError(null);
              setPassword('');
            }}
            className="border-brick/50 text-brick hover:bg-paper"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Delete my account
          </Button>
        </div>
      </div>

      {message && (
        <p className="rounded-xl border border-teal/40 bg-paper px-3.5 py-2.5 text-xs text-teal-deep" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="rounded-xl border border-brick/40 bg-paper px-3.5 py-2.5 text-xs text-brick" role="alert">
          {error}
        </p>
      )}

      {confirmOpen && (
        <form
          onSubmit={(e) => void handleDeleteAccount(e)}
          className="space-y-3 rounded-xl border border-brick/40 bg-paper p-4"
        >
          <p className="text-xs leading-relaxed text-ink">
            This permanently deletes your account, private Dr. Arivu viva sessions, word bank,
            warm-up history, and your own Minutes Box summaries (without affecting other
            participants’ copies). Enter your password to confirm.
          </p>
          <Input
            label="Confirm password"
            type="password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="danger" disabled={deleting}>
              {deleting ? 'Deleting…' : 'Permanently delete account'}
            </Button>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}

import { useAutoAnimate } from '@formkit/auto-animate/react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../components/ui/Button.js';
import { Input } from '../components/ui/Input.js';
import { ApiRequestError } from '../lib/api.js';
import { useAuth } from '../lib/auth.js';
import { useI18n } from '../lib/i18n.js';

export function LoginPage() {
  const { login } = useAuth();
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isFacultyHint = searchParams.get('role') === 'faculty';
  const [formRef] = useAutoAnimate<HTMLFormElement>();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login({ email, password });
      navigate(user.onboardingComplete ? '/dashboard' : '/onboarding');
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to sign in right now.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="mx-auto w-full max-w-md px-4 py-8 sm:py-12"
      lang={lang}
      style={lang === 'ta' ? { fontFamily: 'var(--font-tamil)' } : undefined}
    >
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-teal-deep sm:text-3xl">
          {isFacultyHint ? t('login.facultyTitle') : t('login.title')}
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          {t('login.subtitle')}
        </p>
      </div>

      <form
        ref={formRef}
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-4 rounded-2xl border border-line bg-surface p-5 sm:p-6"
      >
        {error && (
          <div
            className="rounded-xl border border-brick/50 bg-paper px-3.5 py-2.5 text-xs font-medium text-brick"
            role="alert"
          >
            {error}
          </div>
        )}

        <Input
          label={t('login.email')}
          type="email"
          autoComplete="email"
          placeholder="Enter your college email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <Input
          label={t('login.password')}
          type="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        <Button type="submit" fullWidth disabled={submitting}>
          {submitting ? t('login.submitting') : t('login.submit')}
        </Button>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-ink-muted">
          <Link to="/reset" className="font-medium text-teal-deep underline">
            {t('login.forgot')}
          </Link>
          <Link to="/register" className="font-semibold text-teal-deep underline">
            {t('login.create')}
          </Link>
        </div>
      </form>
    </div>
  );
}

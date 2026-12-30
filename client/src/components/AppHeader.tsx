import { Link } from 'react-router-dom';
import { Wifi } from 'lucide-react';
import { useAuth } from '../lib/auth.js';
import { useI18n } from '../lib/i18n.js';
import { useLowData } from '../lib/lowData.js';
import { ThemeToggle } from './ThemeToggle.js';
import { Button } from './ui/Button.js';
import { ThunivuMark } from './ui/ThunivuMark.js';

export function AppHeader() {
  const { user, logout } = useAuth();
  const { lang, toggleLang, t } = useI18n();
  const { lowData, toggleLowData } = useLowData();

  return (
    <header className="border-b border-line bg-paper">
      <div className="mx-auto flex w-full max-w-[90rem] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:flex-nowrap lg:px-8">
        <Link to="/" className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap text-teal-deep">
          <ThunivuMark className="h-9 w-9 shrink-0" />
          <span className="flex items-baseline gap-2">
            <span className="text-xl font-bold tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
              Thunivu
            </span>
            <span
              className="hidden text-xs text-ink-muted sm:inline"
              lang="ta"
              style={{ fontFamily: 'var(--font-tamil)' }}
            >
              துணிவு
            </span>
          </span>
        </Link>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 lg:flex-nowrap">
          <Link
            to="/about"
            className="hidden min-h-11 shrink-0 items-center whitespace-nowrap px-2 text-xs font-medium text-ink-muted hover:text-ink sm:inline-flex"
          >
            {t('nav.aboutDemo')}
          </Link>
          <button
            type="button"
            onClick={toggleLang}
            aria-label="Switch interface language between English and Tamil"
            aria-pressed={lang === 'ta'}
            className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border border-line bg-surface px-3 text-xs font-semibold text-ink hover:border-teal"
          >
            <span className={lang === 'en' ? 'text-teal-deep' : 'text-ink-muted'}>EN</span>
            <span className="mx-1 text-ink-muted">/</span>
            <span
              lang="ta"
              style={{ fontFamily: 'var(--font-tamil)' }}
              className={lang === 'ta' ? 'text-teal-deep' : 'text-ink-muted'}
            >
              த
            </span>
          </button>
          <button
            type="button"
            onClick={toggleLowData}
            aria-pressed={lowData}
            title="Toggle Low-Data Mode (defaults to text-only rooms & reduced motion)"
            className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-semibold ${
              lowData
                ? 'border-amber bg-amber text-on-amber'
                : 'border-line bg-surface text-ink-muted hover:border-teal hover:text-ink'
            }`}
          >
            <Wifi className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">{lowData ? t('nav.lowDataOn') : t('nav.lowData')}</span>
          </button>
          <div className="shrink-0">
            <ThemeToggle />
          </div>
          {user ? (
            <>
              <Link
                to="/word-bank"
                className="hidden min-h-11 shrink-0 items-center whitespace-nowrap px-2 text-xs font-medium text-ink-muted hover:text-ink sm:inline-flex"
              >
                {t('nav.wordBank')}
              </Link>
              <Link
                to="/history"
                className="hidden min-h-11 shrink-0 items-center whitespace-nowrap px-2 text-xs font-medium text-ink-muted hover:text-ink sm:inline-flex"
              >
                {t('nav.history')}
              </Link>
              {(user.role === 'faculty' || user.role === 'admin') && (
                <Link
                  to="/faculty"
                  className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border border-teal px-3 text-xs font-semibold text-teal-deep hover:bg-paper"
                >
                  {t('nav.faculty')}
                </Link>
              )}
              <Link
                to="/dashboard"
                className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border border-line bg-surface px-3.5 text-xs font-semibold text-ink hover:border-teal"
              >
                {t('nav.dashboard')}
              </Link>
              <Button variant="ghost" onClick={() => void logout()} className="shrink-0 whitespace-nowrap px-2.5 text-xs">
                {t('nav.signOut')}
              </Button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border border-line-strong bg-surface px-4 text-xs font-semibold text-ink hover:border-teal"
              >
                {t('nav.logIn')}
              </Link>
              <Link
                to="/register"
                className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full bg-teal px-4 text-xs font-semibold text-on-teal hover:bg-teal-deep"
              >
                {t('nav.signUp')}
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

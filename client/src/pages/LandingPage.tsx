import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { HeroStudyCirclePreview } from '../components/HeroStudyCirclePreview.js';
import { useI18n } from '../lib/i18n.js';

export function LandingPage() {
  const { t, lang } = useI18n();
  const taStyle = lang === 'ta' ? { fontFamily: 'var(--font-tamil)' } : undefined;
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      <section className="grid grid-cols-1 gap-8 md:grid-cols-[1.12fr_0.88fr] md:items-center md:gap-12">
        <div className="space-y-5" lang={lang} style={taStyle}>
          <p className="inline-flex min-h-7 items-center rounded-full bg-amber px-3 text-xs font-semibold text-on-amber">
            {t('landing.badge')}
          </p>

          <h1 className="text-3xl font-bold leading-tight tracking-tight text-teal-deep sm:text-5xl">
            {t('landing.headline')}
          </h1>

          <p className="max-w-lg text-base leading-relaxed text-ink-muted">
            {t('landing.subcopy')}
          </p>

          <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
            <Link
              to="/demo"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-teal px-6 text-sm font-semibold text-on-teal transition-colors hover:bg-teal-deep"
            >
              {t('landing.tryDemo')}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              to="/login"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-teal bg-surface px-6 text-sm font-semibold text-teal-deep transition-colors hover:bg-paper"
            >
              {t('landing.studentLogin')}
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs text-ink-muted">
            <span>{t('landing.noteAvatar')}</span>
            <span aria-hidden="true">·</span>
            <span>{t('landing.noteNoVideo')}</span>
            <span aria-hidden="true">·</span>
            <span>{t('landing.noteRounds')}</span>
            <span aria-hidden="true">·</span>
            <Link to="/login?role=faculty" className="font-semibold text-teal-deep underline">
              {t('landing.facultyLogin')}
            </Link>
          </div>
        </div>

        <HeroStudyCirclePreview />
      </section>

      <section
        aria-label="How Thunivu works"
        className="mt-12 grid grid-cols-1 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface md:grid-cols-3 md:divide-x md:divide-y-0"
      >
        <div className="px-5 py-5">
          <p className="text-xs font-semibold text-teal">01</p>
          <h2 className="mt-1 text-base font-bold text-teal-deep">Pick your subject unit</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Practice PH3151, GE3151, EE3251, and CS3151 concepts with timed speaking prompts.
          </p>
        </div>
        <div className="px-5 py-5">
          <p className="text-xs font-semibold text-teal">02</p>
          <h2 className="mt-1 text-base font-bold text-teal-deep">Speak with role cards</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Rotate between Explainer, Questioner, and Summarizer. Switch to Tamil cues anytime.
          </p>
        </div>
        <div className="px-5 py-5">
          <p className="text-xs font-semibold text-teal">03</p>
          <h2 className="mt-1 text-base font-bold text-teal-deep">Private notes & badges</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Review clarity tips for yourself only, plus anonymous positive-only peer badges.
          </p>
        </div>
      </section>
    </div>
  );
}

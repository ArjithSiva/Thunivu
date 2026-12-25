import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Compass, Mic, Play } from 'lucide-react';
import { SyllabusResponseSchema, type SyllabusResponse } from '@thunivu/shared';
import { AvatarGlyph } from '../components/ui/AvatarGlyph.js';
import { PrivacyPanel } from '../components/PrivacyPanel.js';
import { useAuth } from '../lib/auth.js';
import { useI18n } from '../lib/i18n.js';

export function DashboardPage() {
  const { user, demoNotice, loading: authLoading } = useAuth();
  const { t } = useI18n();
  const [syllabus, setSyllabus] = useState<SyllabusResponse | null>(null);
  const [syllabusError, setSyllabusError] = useState<string | null>(null);
  const [syllabusLoading, setSyllabusLoading] = useState(true);

  useEffect(() => {
    fetch('/api/syllabus', { credentials: 'include' })
      .then(async (res) => {
        const json: unknown = await res.json();
        const parsed = SyllabusResponseSchema.safeParse(json);
        if (!parsed.success) {
          throw new Error('Could not parse syllabus data.');
        }
        setSyllabus(parsed.data);
      })
      .catch(() => {
        setSyllabusError('Could not load syllabus topics right now.');
      })
      .finally(() => setSyllabusLoading(false));
  }, []);

  if (authLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-ink-muted" role="status">
        Loading your dashboard…
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      {(demoNotice || syllabus?.demoNotice) && (
        <div className="rounded-xl border border-amber/60 bg-amber-soft px-4 py-2.5 text-xs text-ink">
          <strong className="font-semibold">Demo response:</strong>{' '}
          {(demoNotice ?? syllabus?.demoNotice ?? '').replace(/^Demo response:\s*/i, '')}
        </div>
      )}

      {/* Header card */}
      <section className="flex flex-col gap-4 rounded-3xl border border-line bg-surface p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-[2.5px] border-teal bg-paper">
            <AvatarGlyph glyph={user?.avatar ?? 'circuit'} className="h-8 w-8" />
          </div>
          <div>
            <p className="text-xs font-semibold text-teal">
              {user
                ? user.role === 'faculty'
                  ? t('dashboard.faculty')
                  : t('dashboard.student')
                : t('dashboard.guest')}
            </p>
            <h1 className="text-2xl font-bold text-teal-deep">
              {user
                ? user.profile.displayMode === 'pseudonym'
                  ? user.pseudonym
                  : user.profile.name
                : t('dashboard.welcome')}
            </h1>
            <p className="text-xs text-ink-muted">
              {user
                ? `${user.profile.department} · Semester ${user.profile.semester} · ${user.profile.college}`
                : 'Sign in to save progress, or try the 3-person demo circle right away.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to="/demo"
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-teal px-5 text-xs font-semibold text-on-teal hover:bg-teal-deep"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            Try Demo Session
          </Link>
          {user ? (
            <Link
              to="/onboarding"
              className="inline-flex min-h-11 items-center rounded-full border border-teal bg-surface px-4 text-xs font-semibold text-teal-deep hover:bg-paper"
            >
              Edit profile
            </Link>
          ) : (
            <Link
              to="/login"
              className="inline-flex min-h-11 items-center rounded-full border border-teal bg-surface px-4 text-xs font-semibold text-teal-deep hover:bg-paper"
            >
              Sign in
            </Link>
          )}
        </div>
      </section>

      {user && !user.canJoinPeerRooms && (
        <div
          className="rounded-2xl border border-brick/40 bg-surface p-4 text-sm text-ink"
          role="alert"
        >
          <p className="font-semibold text-brick">Live peer rooms are currently blocked</p>
          <p className="mt-1 text-xs text-ink-muted">
            Peer circles require 18+ confirmation along with audio and analytics consent. You can
            still practice in solo demo mode.
          </p>
        </div>
      )}

      {/* Primary actions */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-5">
          <div>
            <span className="inline-flex min-h-7 items-center rounded-full bg-amber px-3 text-xs font-semibold text-on-amber">
              Speaking circles
            </span>
            <h2 className="mt-3 text-xl font-bold text-teal-deep">Start a Speaking Circle</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              A 3-person circle takes about <strong>15 minutes</strong>; a 4-person circle takes
              about <strong>20 minutes</strong> so every participant explains once.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              to="/match"
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-teal px-5 text-xs font-semibold text-on-teal hover:bg-teal-deep"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              Join live circle
            </Link>
            <Link
              to="/topics"
              className="inline-flex min-h-11 items-center rounded-full border border-teal bg-surface px-4 text-xs font-semibold text-teal-deep hover:bg-paper"
            >
              Pick topic & mode
            </Link>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-5">
          <div>
            <span className="inline-flex min-h-7 items-center rounded-full border border-line bg-paper px-3 text-xs font-semibold text-ink">
              Private sandbox · Recommendation only
            </span>
            <h2 className="mt-3 text-xl font-bold text-teal-deep">AI Viva Simulator</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Practice solo with Dr. Arivu before joining a live circle. Gentle and Exam modes are
              private and never gate peer participation.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              to="/viva"
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-teal bg-surface px-5 text-xs font-semibold text-teal-deep hover:bg-paper"
            >
              <Mic className="h-4 w-4" aria-hidden="true" />
              Practice solo with Dr. Arivu
            </Link>
            <Link
              to="/warmup"
              className="inline-flex min-h-11 items-center rounded-full border border-line-strong bg-paper px-4 text-xs font-semibold text-ink hover:border-teal"
            >
              60s warm-up
            </Link>
            <Link
              to="/word-bank"
              className="inline-flex min-h-11 items-center rounded-full border border-line-strong bg-paper px-4 text-xs font-semibold text-ink hover:border-teal"
            >
              My word bank
            </Link>
          </div>
        </div>
      </section>

      {/* Today's TalkRooms */}
      <section aria-labelledby="talkrooms-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="talkrooms-heading" className="text-xl font-bold text-teal-deep">
            Today’s TalkRooms
          </h2>
          <Link to="/topics" className="text-xs font-semibold text-teal-deep underline">
            Browse all topics
          </Link>
        </div>

        {syllabusLoading && (
          <div className="rounded-2xl border border-line bg-surface p-5 text-sm text-ink-muted" role="status">
            Loading syllabus topics…
          </div>
        )}

        {syllabusError && (
          <div className="rounded-2xl border border-brick/40 bg-surface p-5 text-sm text-brick" role="alert">
            {syllabusError}
          </div>
        )}

        {syllabus && syllabus.subjects.length === 0 && (
          <div className="rounded-2xl border border-line bg-surface p-5 text-sm text-ink-muted">
            No subjects are seeded yet. Run the seed script or check service status.
          </div>
        )}

        {syllabus && syllabus.subjects.length > 0 && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {syllabus.subjects.map((subject) => {
              const firstUnit = subject.units[0];
              const promptCount = syllabus.prompts.filter((p) => p.subjectCode === subject.code).length;
              return (
                <article
                  key={subject.code}
                  className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-teal">{subject.code}</span>
                      {subject.needsFacultyReview && (
                        <span className="rounded-full bg-amber-soft px-2.5 py-0.5 text-xs font-medium text-ink">
                          Pending faculty check
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1.5 text-base font-bold text-teal-deep">{subject.name}</h3>
                    {firstUnit && (
                      <p className="mt-1 text-xs text-ink-muted">
                        Unit {firstUnit.unitNumber}: {firstUnit.title} · {promptCount} prompts
                      </p>
                    )}
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <Link
                      to={`/demo?subject=${subject.code}`}
                      className="inline-flex min-h-10 items-center rounded-full border border-teal bg-paper px-3.5 text-xs font-semibold text-teal-deep hover:bg-teal hover:text-on-teal"
                    >
                      Try demo on {subject.shortName}
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Upcoming Faculty Sessions */}
      <section aria-labelledby="scheduled-heading" className="rounded-2xl border border-line bg-surface p-5">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-teal" aria-hidden="true" />
          <h2 id="scheduled-heading" className="text-base font-bold text-teal-deep">
            Upcoming faculty-backed sessions
          </h2>
        </div>
        {syllabus && syllabus.scheduledSessions.length > 0 ? (
          <ul className="mt-3 divide-y divide-line">
            {syllabus.scheduledSessions.map((session) => (
              <li key={session.id} className="flex items-center justify-between py-2.5 text-sm">
                <span>{session.title}</span>
                <span className="text-xs text-ink-muted">{session.durationMinutes} min</span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-ink-muted">
              No scheduled class circles yet. Faculty can schedule TalkRooms from the Faculty Dashboard.
            </p>
            <Link
              to="/warmup"
              className="inline-flex min-h-10 shrink-0 items-center rounded-full border border-line-strong bg-paper px-4 text-xs font-semibold text-ink hover:border-teal"
            >
              Try 60s warm-up instead
            </Link>
          </div>
        )}
      </section>

      {user && <PrivacyPanel />}
    </div>
  );
}

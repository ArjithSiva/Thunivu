import { useAutoAnimate } from '@formkit/auto-animate/react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  SyllabusResponseSchema,
  type PromptLevel,
  type Regulation,
  type SyllabusResponse,
} from '@thunivu/shared';
import { cn } from '../lib/utils.js';

export function TopicsPage() {
  const [syllabus, setSyllabus] = useState<SyllabusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [regulation, setRegulation] = useState<Regulation>('R2021');
  const [subjectCode, setSubjectCode] = useState<string>('EE3251');
  const [level, setLevel] = useState<PromptLevel | 'all'>('all');
  const [roomMode, setRoomMode] = useState<'public' | 'private'>('public');
  const [identityMode, setIdentityMode] = useState<'pseudonym' | 'real_name'>('pseudonym');
  const [listRef] = useAutoAnimate<HTMLUListElement>();

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetch(`/api/syllabus?regulation=${regulation}`, { credentials: 'include' })
      .then(async (res) => {
        const json: unknown = await res.json();
        const parsed = SyllabusResponseSchema.parse(json);
        setSyllabus(parsed);
        setSubjectCode((prev) =>
          parsed.subjects.some((s) => s.code === prev) ? prev : (parsed.subjects[0]?.code ?? ''),
        );
      })
      .catch(() => setError('Could not load syllabus catalog right now.'))
      .finally(() => setLoading(false));
  }, [regulation]);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-ink-muted" role="status">
        Loading topic picker…
      </div>
    );
  }

  if (error || !syllabus) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-2xl border border-brick/40 bg-surface p-6 text-center">
          <p className="text-sm font-semibold text-brick">{error ?? 'Unavailable'}</p>
          <Link
            to="/dashboard"
            className="mt-4 inline-flex min-h-11 items-center rounded-full border border-teal px-5 text-xs font-semibold text-teal-deep"
          >
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }

  const activeSubject = syllabus.subjects.find((s) => s.code === subjectCode) ?? syllabus.subjects[0];
  const filteredPrompts = syllabus.prompts.filter((p) => {
    if (activeSubject && p.subjectCode !== activeSubject.code) return false;
    if (level !== 'all' && p.level !== level) return false;
    return true;
  });

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-teal-deep sm:text-3xl">Topic & mode picker</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Choose your regulation, subject, difficulty level, and how you want to appear inside the circle.
          </p>
        </div>
        <div
          role="group"
          aria-label="Anna University Regulation"
          className="inline-flex rounded-full border border-line bg-surface p-1"
        >
          {(['R2021', 'R2025'] as const).map((reg) => (
            <button
              key={reg}
              type="button"
              onClick={() => setRegulation(reg)}
              aria-pressed={regulation === reg}
              className={cn(
                'min-h-10 rounded-full px-4 text-xs font-semibold transition-colors',
                regulation === reg
                  ? 'bg-teal text-on-teal'
                  : 'text-ink-muted hover:text-ink',
              )}
            >
              {reg}
            </button>
          ))}
        </div>
      </div>

      {/* Subject tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Subjects">
        {syllabus.subjects.map((subject) => {
          const active = activeSubject?.code === subject.code;
          return (
            <button
              key={subject.code}
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => setSubjectCode(subject.code)}
              className={cn(
                'min-h-11 rounded-full border px-4 text-xs font-semibold transition-colors',
                active
                  ? 'border-teal bg-teal text-on-teal'
                  : 'border-line-strong bg-surface text-ink hover:border-teal',
              )}
            >
              {subject.code} · {subject.shortName}
            </button>
          );
        })}
      </div>

      {activeSubject?.reviewNote && (
        <div className="rounded-xl border border-amber/60 bg-amber-soft px-4 py-2.5 text-xs text-ink">
          <strong className="font-semibold">Faculty review note:</strong> {activeSubject.reviewNote}
        </div>
      )}

      {/* Mode & identity options */}
      <section className="grid grid-cols-1 gap-4 rounded-2xl border border-line bg-surface p-5 sm:grid-cols-2">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-ink">Circle mode</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setRoomMode('public')}
              className={cn(
                'min-h-11 rounded-xl border px-3 text-xs font-semibold',
                roomMode === 'public'
                  ? 'border-teal bg-teal text-on-teal'
                  : 'border-line-strong bg-paper text-ink',
              )}
            >
              Public auto-match
            </button>
            <button
              type="button"
              onClick={() => setRoomMode('private')}
              className={cn(
                'min-h-11 rounded-xl border px-3 text-xs font-semibold',
                roomMode === 'private'
                  ? 'border-teal bg-teal text-on-teal'
                  : 'border-line-strong bg-paper text-ink',
              )}
            >
              Private join code
            </button>
          </div>
          <p className="text-xs text-ink-muted">
            {roomMode === 'public'
              ? 'Matches 3–4 peers (~15–20 min). Live matching opens in Phase 3.'
              : 'Share a join code with friends or your lab section (Phase 3).'}
          </p>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-ink">Identity in room</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setIdentityMode('pseudonym')}
              className={cn(
                'min-h-11 rounded-xl border px-3 text-xs font-semibold',
                identityMode === 'pseudonym'
                  ? 'border-teal bg-teal text-on-teal'
                  : 'border-line-strong bg-paper text-ink',
              )}
            >
              Avatar + pseudonym
            </button>
            <button
              type="button"
              onClick={() => setIdentityMode('real_name')}
              className={cn(
                'min-h-11 rounded-xl border px-3 text-xs font-semibold',
                identityMode === 'real_name'
                  ? 'border-teal bg-teal text-on-teal'
                  : 'border-line-strong bg-paper text-ink',
              )}
            >
              Real name
            </button>
          </div>
          <p className="text-xs text-ink-muted">
            Peers see your avatar; admins can map IDs for attendance or safety only.
          </p>
        </div>
      </section>

      {/* Level filter */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-ink">Difficulty:</span>
        {(['all', 1, 2, 3] as const).map((lvl) => (
          <button
            key={String(lvl)}
            type="button"
            onClick={() => setLevel(lvl)}
            className={cn(
              'min-h-10 rounded-full border px-3.5 text-xs font-semibold',
              level === lvl
                ? 'border-amber bg-amber text-on-amber'
                : 'border-line bg-surface text-ink hover:border-teal',
            )}
          >
            {lvl === 'all'
              ? 'All levels'
              : lvl === 1
                ? 'Level 1 · Define'
                : lvl === 2
                  ? 'Level 2 · Compare'
                  : 'Level 3 · Apply'}
          </button>
        ))}
      </div>

      {/* Prompt list */}
      <ul ref={listRef} className="space-y-3">
        {filteredPrompts.map((prompt) => (
          <li
            key={prompt.id}
            className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-amber px-2.5 py-0.5 text-xs font-semibold text-on-amber">
                  Level {prompt.level} · {prompt.levelLabel}
                </span>
                <span className="text-xs text-ink-muted">{prompt.durationSeconds}s</span>
              </div>
              <p className="text-sm font-medium leading-relaxed text-ink">{prompt.promptText}</p>
            </div>
            <Link
              to={`/demo?subject=${prompt.subjectCode}&prompt=${prompt.id}`}
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full bg-teal px-4 text-xs font-semibold text-on-teal hover:bg-teal-deep"
            >
              Try in demo
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AVATAR_OPTIONS,
  COURSES,
  generatePseudonym,
  type DisplayMode,
  type Regulation,
} from '@thunivu/shared';
import { AvatarGlyph } from '../components/ui/AvatarGlyph.js';
import { Button } from '../components/ui/Button.js';
import { Input } from '../components/ui/Input.js';
import { ApiRequestError } from '../lib/api.js';
import { useAuth } from '../lib/auth.js';
import { cn } from '../lib/utils.js';

export function OnboardingPage() {
  const { user, loading, updateProfile } = useAuth();
  const navigate = useNavigate();

  const [displayMode, setDisplayMode] = useState<DisplayMode>(
    user?.profile.displayMode ?? 'pseudonym',
  );
  const [pseudonym, setPseudonym] = useState(user?.pseudonym ?? generatePseudonym());
  const [avatar, setAvatar] = useState(user?.avatar ?? 'circuit');
  const [confidence, setConfidence] = useState<number>(user?.baselineConfidence ?? 2);
  const [regulation, setRegulation] = useState<Regulation>('R2021');
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>(
    user?.profile.enrolledSubjects.length ? user.profile.enrolledSubjects : ['PH3151', 'EE3251'],
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (loading) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12 text-center text-sm text-ink-muted" role="status">
        Loading your profile…
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-2xl border border-line bg-surface p-6 text-center">
          <h1 className="text-xl font-bold text-teal-deep">Sign in first</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Create an account or sign in to choose your circle avatar and subjects.
          </p>
          <Link
            to="/login"
            className="mt-4 inline-flex min-h-11 items-center rounded-full bg-teal px-6 text-sm font-semibold text-on-teal"
          >
            Go to login
          </Link>
        </div>
      </div>
    );
  }

  function toggleSubject(code: string) {
    setSelectedSubjects((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code],
    );
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await updateProfile({
        displayMode,
        pseudonym,
        avatar,
        baselineConfidence: confidence,
        enrolledSubjects: selectedSubjects,
      });
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to save profile right now.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-lg px-4 py-8 sm:py-10">
      <div className="mb-6">
        <p className="text-xs font-semibold text-teal">Step 2 of 2</p>
        <h1 className="mt-1 text-2xl font-bold text-teal-deep sm:text-3xl">
          Pick how peers see you
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          You can change your display mode or avatar anytime before joining a room.
        </p>
      </div>

      <form
        onSubmit={(e) => void handleSave(e)}
        className="space-y-5 rounded-2xl border border-line bg-surface p-5 sm:p-6"
      >
        {error && (
          <div
            className="rounded-xl border border-brick/50 bg-paper px-3.5 py-2.5 text-xs font-medium text-brick"
            role="alert"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Display mode">
          <button
            type="button"
            onClick={() => setDisplayMode('pseudonym')}
            className={cn(
              'min-h-11 rounded-full border text-xs font-semibold transition-colors',
              displayMode === 'pseudonym'
                ? 'border-teal bg-teal text-on-teal'
                : 'border-line-strong bg-surface text-ink hover:border-teal',
            )}
          >
            Avatar + pseudonym
          </button>
          <button
            type="button"
            onClick={() => setDisplayMode('real_name')}
            className={cn(
              'min-h-11 rounded-full border text-xs font-semibold transition-colors',
              displayMode === 'real_name'
                ? 'border-teal bg-teal text-on-teal'
                : 'border-line-strong bg-surface text-ink hover:border-teal',
            )}
          >
            Real name
          </button>
        </div>

        <div className="flex flex-col items-center gap-4 rounded-3xl border border-line bg-paper p-5">
          <div className="flex h-20 w-20 items-center justify-center rounded-full border-[2.5px] border-teal bg-surface">
            <AvatarGlyph glyph={avatar} className="h-10 w-10" />
          </div>
          <div className="text-center">
            <p className="text-lg font-bold text-teal-deep" style={{ fontFamily: 'var(--font-display)' }}>
              {displayMode === 'pseudonym' ? pseudonym : user.profile.name}
            </p>
            <button
              type="button"
              onClick={() => setPseudonym(generatePseudonym())}
              className="mt-1 min-h-9 text-xs font-semibold text-teal-deep underline"
            >
              Randomize pseudonym
            </button>
          </div>

          <div className="grid w-full grid-cols-3 gap-2 sm:grid-cols-6">
            {AVATAR_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAvatar(opt.id)}
                aria-label={`${opt.label} avatar`}
                aria-pressed={avatar === opt.id}
                className={cn(
                  'flex h-12 items-center justify-center rounded-full border bg-surface transition-colors',
                  avatar === opt.id ? 'border-2 border-teal' : 'border-line hover:border-teal',
                )}
              >
                <AvatarGlyph glyph={opt.glyph} className="h-6 w-6" />
              </button>
            ))}
          </div>
        </div>

        <Input
          label="Pseudonym"
          value={pseudonym}
          onChange={(e) => setPseudonym(e.target.value)}
          hint="Letters, numbers, or underscore only. Shown to peers instead of your real name."
        />

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-ink">Enrolled subjects</p>
            <div
              role="group"
              aria-label="Anna University Regulation"
              className="inline-flex rounded-full border border-line bg-paper p-0.5"
            >
              {(['R2021', 'R2025'] as const).map((reg) => (
                <button
                  key={reg}
                  type="button"
                  onClick={() => setRegulation(reg)}
                  aria-pressed={regulation === reg}
                  className={cn(
                    'min-h-8 rounded-full px-3 text-[11px] font-semibold transition-colors',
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
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {COURSES.filter((c) => c.regulationCode === regulation).map((course) => {
              const active = selectedSubjects.includes(course.code);
              return (
                <button
                  key={course.code}
                  type="button"
                  onClick={() => toggleSubject(course.code)}
                  aria-pressed={active}
                  className={cn(
                    'flex min-h-11 flex-col items-start rounded-xl border px-3 py-2 text-left text-xs transition-colors',
                    active
                      ? 'border-teal bg-paper text-teal-deep'
                      : 'border-line bg-surface text-ink hover:border-teal',
                  )}
                >
                  <span className="font-bold">{course.code}</span>
                  <span className="text-ink-muted">{course.shortName}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-ink">
            How comfortable are you explaining concepts in English? (1–5)
          </p>
          <div className="grid grid-cols-5 gap-2">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setConfidence(value)}
                aria-pressed={confidence === value}
                className={cn(
                  'min-h-11 rounded-lg border text-sm font-bold transition-colors',
                  confidence === value
                    ? 'border-amber bg-amber text-on-amber'
                    : 'border-line-strong bg-surface text-ink hover:border-teal',
                )}
              >
                {value}
              </button>
            ))}
          </div>
        </div>

        <Button type="submit" fullWidth disabled={saving}>
          {saving ? 'Saving profile…' : 'Enter dashboard'}
        </Button>
      </form>
    </div>
  );
}

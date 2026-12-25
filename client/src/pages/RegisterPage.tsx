import { useAutoAnimate } from '@formkit/auto-animate/react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { SchoolMedium } from '@thunivu/shared';
import { Button } from '../components/ui/Button.js';
import { Checkbox } from '../components/ui/Checkbox.js';
import { Input } from '../components/ui/Input.js';
import { Select } from '../components/ui/Select.js';
import { ApiRequestError } from '../lib/api.js';
import { useAuth } from '../lib/auth.js';
import { useI18n } from '../lib/i18n.js';
import { cn } from '../lib/utils.js';

const MEDIUMS: { value: SchoolMedium; label: string }[] = [
  { value: 'tamil', label: 'Tamil' },
  { value: 'english', label: 'English' },
  { value: 'other', label: 'Other' },
];

export function RegisterPage() {
  const { register } = useAuth();
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [formRef] = useAutoAnimate<HTMLFormElement>();

  const [role, setRole] = useState<'student' | 'faculty'>('student');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [college, setCollege] = useState('');
  const [department, setDepartment] = useState('');
  const [semester, setSemester] = useState(1);
  const [schoolMedium, setSchoolMedium] = useState<SchoolMedium>('tamil');
  const [password, setPassword] = useState('');
  const [facultyInviteCode, setFacultyInviteCode] = useState('');

  const [isAdultConfirmed, setIsAdultConfirmed] = useState(false);
  const [audioProcessing, setAudioProcessing] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [transparencyAcknowledged, setTransparencyAcknowledged] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await register({
        role,
        name,
        email,
        college,
        department,
        semester,
        schoolMedium,
        password,
        facultyInviteCode: role === 'faculty' ? facultyInviteCode : undefined,
        consents: {
          isAdultConfirmed,
          audioProcessing,
          analytics,
          transparencyAcknowledged,
        },
      });
      navigate('/onboarding');
    } catch (err) {
      setError(
        err instanceof ApiRequestError ? err.message : 'Unable to create your account right now.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="mx-auto w-full max-w-lg px-4 py-8 sm:py-10"
      lang={lang}
      style={lang === 'ta' ? { fontFamily: 'var(--font-tamil)' } : undefined}
    >
      <div className="mb-6">
        <p className="text-xs font-semibold text-teal">Step 1 of 2</p>
        <h1 className="mt-1 text-2xl font-bold text-teal-deep sm:text-3xl">{t('register.title')}</h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          Set up your profile and review how speech audio and anonymity work.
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

        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Account role">
          <button
            type="button"
            onClick={() => setRole('student')}
            className={cn(
              'min-h-11 rounded-full border text-xs font-semibold transition-colors',
              role === 'student'
                ? 'border-teal bg-teal text-on-teal'
                : 'border-line-strong bg-surface text-ink hover:border-teal',
            )}
          >
            Student
          </button>
          <button
            type="button"
            onClick={() => setRole('faculty')}
            className={cn(
              'min-h-11 rounded-full border text-xs font-semibold transition-colors',
              role === 'faculty'
                ? 'border-teal bg-teal text-on-teal'
                : 'border-line-strong bg-surface text-ink hover:border-teal',
            )}
          >
            Faculty (invite code)
          </button>
        </div>

        <Input
          label="Full name"
          placeholder="Enter your full name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />

        <Input
          label="College email"
          type="email"
          autoComplete="email"
          placeholder="Enter your college email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <Input
          label="College"
          placeholder="Enter your college name"
          value={college}
          onChange={(e) => setCollege(e.target.value)}
          required
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label="Department"
            placeholder="Enter your department"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            required
          />
          <Select
            id="semester-select"
            label="Semester"
            value={String(semester)}
            onValueChange={(v) => setSemester(Number(v))}
            options={[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => ({
              value: String(sem),
              label: `Semester ${sem}`,
            }))}
          />
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-ink">Primary school medium</span>
          <div className="grid grid-cols-3 gap-2">
            {MEDIUMS.map((m) => (
              <button
                key={m.value}
                type="button"
                onClick={() => setSchoolMedium(m.value)}
                className={cn(
                  'min-h-11 rounded-lg border text-xs font-semibold transition-colors',
                  schoolMedium === m.value
                    ? 'border-teal bg-teal text-on-teal'
                    : 'border-line-strong bg-surface text-ink hover:border-teal',
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {role === 'faculty' && (
          <Input
            label="Faculty invite code"
            placeholder="Enter the invite code from your admin"
            value={facultyInviteCode}
            onChange={(e) => setFacultyInviteCode(e.target.value)}
            required
          />
        )}

        <Input
          label="Password"
          type="password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          minLength={8}
          required
        />

        <div className="rounded-xl border border-amber/60 bg-amber-soft px-3.5 py-3 text-xs leading-relaxed text-ink">
          <strong className="font-semibold">Cloud speech note:</strong> Spoken audio may be
          processed by cloud services to generate live transcripts and Tamil cues, and is discarded
          afterwards.
        </div>

        <div className="space-y-2.5">
          <div className="rounded-xl border border-line bg-paper px-3 py-1.5">
            <Checkbox
              id="consent-adult"
              checked={isAdultConfirmed}
              onCheckedChange={setIsAdultConfirmed}
            >
              <strong className="block text-ink">I confirm I am 18 years or older.</strong>
              <span className="mt-0.5 block text-brick">
                Required for live peer rooms. If unchecked, you can still use solo demo mode.
              </span>
            </Checkbox>
          </div>

          <div className="rounded-xl border border-line bg-paper px-3 py-1.5">
            <Checkbox
              id="consent-audio"
              checked={audioProcessing}
              onCheckedChange={setAudioProcessing}
              required
            >
              <strong className="block text-ink">Audio processing consent (required)</strong>
              <span className="mt-0.5 block text-ink-muted">
                Allow speech-to-text processing during speaking turns and the Thought Scaffolder.
              </span>
            </Checkbox>
          </div>

          <div className="rounded-xl border border-line bg-paper px-3 py-1.5">
            <Checkbox
              id="consent-analytics"
              checked={analytics}
              onCheckedChange={setAnalytics}
              required
            >
              <strong className="block text-ink">Anonymized analytics consent (required)</strong>
              <span className="mt-0.5 block text-ink-muted">
                Share aggregate participation trends with faculty — never individual viva transcripts
                or badge givers.
              </span>
            </Checkbox>
          </div>

          <div className="rounded-xl border border-line bg-paper px-3 py-1.5">
            <Checkbox
              id="consent-transparency"
              checked={transparencyAcknowledged}
              onCheckedChange={setTransparencyAcknowledged}
            >
              <span className="text-ink-muted">
                <strong className="text-ink">Transparency:</strong> Anonymity is from peers, not your
                college. Admins can map pseudonyms to student IDs for attendance or safety only.
              </span>
            </Checkbox>
          </div>
        </div>

        <Button type="submit" fullWidth disabled={submitting}>
          {submitting ? 'Creating account…' : 'Continue to profile setup'}
        </Button>

        <p className="text-center text-xs text-ink-muted">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-teal-deep underline">
            Sign in
          </Link>
        </p>
      </form>
    </div>
  );
}

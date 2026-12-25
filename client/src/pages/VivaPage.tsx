import { useAutoAnimate } from '@formkit/auto-animate/react';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Lightbulb,
  Mic,
  RotateCcw,
  ShieldCheck,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  SEEDED_SUBJECTS,
  SttResponseSchema,
  VivaAnswerResponseSchema,
  VivaHintResponseSchema,
  VivaRetryResponseSchema,
  VivaSessionSchema,
  type Regulation,
  type VivaAnswerResponse,
  type VivaDifficulty,
  type VivaMode,
  type VivaQuestionView,
  type VivaSession,
} from '@thunivu/shared';
import { SaveToWordBankButton } from '../components/SaveToWordBankButton.js';
import { ScaffolderDrawer } from '../components/ScaffolderDrawer.js';
import { Button } from '../components/ui/Button.js';
import { Select } from '../components/ui/Select.js';
import { apiRequest, ApiRequestError, ensureCsrfToken } from '../lib/api.js';
import { useAuth } from '../lib/auth.js';
import { registerObjectUrl, revokeObjectUrl } from '../lib/blobRegistry.js';
import { useLowData } from '../lib/lowData.js';
import { cancelSpeech, canUseSpeechSynthesis, speakEnglish } from '../lib/speech.js';

type Phase = 'setup' | 'answering' | 'feedback' | 'rate_post' | 'summary';

const SILENCE_HINT_MS = 8000;

export function VivaPage() {
  const { user, loading: authLoading } = useAuth();
  const { lowData } = useLowData();
  const [searchParams] = useSearchParams();

  // Setup state
  const initialSubject = searchParams.get('subject') ?? 'EE3251';
  const initialReg =
    SEEDED_SUBJECTS.find((s) => s.code === initialSubject)?.regulationCode ?? 'R2021';
  const [regulation, setRegulation] = useState<Regulation>(initialReg);
  const regulationSubjects = SEEDED_SUBJECTS.filter((s) => s.regulationCode === regulation);
  const [subjectCode, setSubjectCode] = useState(
    SEEDED_SUBJECTS.some((s) => s.code === initialSubject) ? initialSubject : 'EE3251',
  );
  const currentSubject =
    regulationSubjects.find((s) => s.code === subjectCode) ??
    regulationSubjects[0] ??
    SEEDED_SUBJECTS[0]!;
  const [unitId, setUnitId] = useState(currentSubject.units[0]?.id ?? 'ee3251-u1');
  const currentUnit =
    currentSubject.units.find((u) => u.id === unitId) ?? currentSubject.units[0]!;
  const [topicId, setTopicId] = useState(currentUnit.topics[0]?.id ?? '');
  const currentTopic =
    currentUnit.topics.find((t) => t.id === topicId) ?? currentUnit.topics[0]!;

  const [difficulty, setDifficulty] = useState<VivaDifficulty>(1);
  const [mode, setMode] = useState<VivaMode>('gentle');
  const [sourceKind, setSourceKind] = useState<'syllabus' | 'abstract'>('syllabus');
  const [customAbstract, setCustomAbstract] = useState('');
  const [questionCount, setQuestionCount] = useState(5);
  const [confidencePre, setConfidencePre] = useState(3);
  const [confidencePost, setConfidencePost] = useState(4);

  // Active session state
  const [phase, setPhase] = useState<Phase>('setup');
  const [session, setSession] = useState<VivaSession | null>(null);
  const [activeQuestion, setActiveQuestion] = useState<VivaQuestionView | null>(null);
  const [lastAnswerResp, setLastAnswerResp] = useState<VivaAnswerResponse | null>(null);
  const [answerText, setAnswerText] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Gentle mode hint & audio
  const [hintText, setHintText] = useState<string | null>(null);
  const [hintDemoLabel, setHintDemoLabel] = useState<string | null>(null);
  const [hintLoading, setHintLoading] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(!lowData && canUseSpeechSynthesis());
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [localAudioUrl, setLocalAudioUrl] = useState<string | null>(null);
  const [showSkeleton, setShowSkeleton] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const silenceTimerRef = useRef<number | null>(null);
  const hasTypedOrSpokenRef = useRef(false);
  const autoMovedRef = useRef(false);

  const [feedbackRef] = useAutoAnimate<HTMLDivElement>();
  const [summaryListRef] = useAutoAnimate<HTMLUListElement>();

  // Keep subject, unit & topic synced when regulation/subject/unit changes
  useEffect(() => {
    const filtered = SEEDED_SUBJECTS.filter((s) => s.regulationCode === regulation);
    if (!filtered.some((s) => s.code === subjectCode) && filtered[0]) {
      setSubjectCode(filtered[0].code);
    }
  }, [regulation, subjectCode]);

  useEffect(() => {
    const subj = SEEDED_SUBJECTS.find((s) => s.code === subjectCode) ?? SEEDED_SUBJECTS[0]!;
    if (!subj.units.some((u) => u.id === unitId)) {
      const nextUnit = subj.units[0]!;
      setUnitId(nextUnit.id);
      setTopicId(nextUnit.topics[0]?.id ?? '');
    }
  }, [subjectCode, unitId]);

  useEffect(() => {
    const subj = SEEDED_SUBJECTS.find((s) => s.code === subjectCode) ?? SEEDED_SUBJECTS[0]!;
    const unit = subj.units.find((u) => u.id === unitId) ?? subj.units[0]!;
    if (!unit.topics.some((t) => t.id === topicId)) {
      setTopicId(unit.topics[0]?.id ?? '');
    }
  }, [subjectCode, unitId, topicId]);

  // Cleanup speech and recorder on unmount
  useEffect(() => {
    return () => {
      cancelSpeech();
      if (silenceTimerRef.current) window.clearTimeout(silenceTimerRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    };
  }, []);

  // Optional spoken question when entering answering phase
  useEffect(() => {
    if (phase === 'answering' && activeQuestion && voiceEnabled) {
      speakEnglish(activeQuestion.questionText);
    } else if (phase !== 'answering') {
      cancelSpeech();
    }
  }, [phase, activeQuestion, voiceEnabled]);

  // Countdown timer during active answering phase
  useEffect(() => {
    if (phase !== 'answering' || !activeQuestion) return;
    autoMovedRef.current = false;

    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          if (!autoMovedRef.current) {
            autoMovedRef.current = true;
            void submitAnswer(true);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, activeQuestion?.questionId]);

  // Gentle mode automatic hint after ~8s of silence
  useEffect(() => {
    if (silenceTimerRef.current) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (phase !== 'answering' || !session || session.mode !== 'gentle' || !activeQuestion) return;
    if (hintText || hasTypedOrSpokenRef.current) return;

    silenceTimerRef.current = window.setTimeout(() => {
      if (!hasTypedOrSpokenRef.current && phase === 'answering') {
        void requestHint(true);
      }
    }, SILENCE_HINT_MS);

    return () => {
      if (silenceTimerRef.current) window.clearTimeout(silenceTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, session?.id, activeQuestion?.questionId, hintText]);

  async function startSession() {
    setError(null);
    if (sourceKind === 'abstract' && customAbstract.trim().length < 20) {
      setError('Paste at least a short lab or project abstract (20+ characters).');
      return;
    }
    setSubmitting(true);
    try {
      const raw = await apiRequest<unknown>('/api/viva/sessions', {
        method: 'POST',
        body: {
          subjectCode,
          unitId,
          topicId,
          customAbstract: sourceKind === 'abstract' ? customAbstract.trim() : undefined,
          difficulty,
          mode,
          questionCount,
          confidencePre,
        },
      });
      const created = VivaSessionSchema.parse(raw);
      setSession(created);
      setActiveQuestion(created.currentQuestion);
      setSecondsLeft(created.currentQuestion?.durationSeconds ?? 60);
      setElapsedSeconds(0);
      setAnswerText('');
      setHintText(null);
      setHintDemoLabel(null);
      hasTypedOrSpokenRef.current = false;
      setShowSkeleton(false);
      setPhase('answering');
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Could not start Viva session.');
    } finally {
      setSubmitting(false);
    }
  }

  async function requestHint(speakInGentle = false) {
    if (!session || session.mode !== 'gentle' || hintLoading) return;
    setHintLoading(true);
    try {
      const raw = await apiRequest<unknown>(`/api/viva/sessions/${session.id}/hint`, {
        method: 'POST',
      });
      const parsed = VivaHintResponseSchema.parse(raw);
      setHintText(parsed.hint);
      setHintDemoLabel(parsed.demoLabel);
      if (speakInGentle && voiceEnabled) {
        speakEnglish(parsed.hint);
      }
    } catch {
      // Non-fatal in gentle mode
    } finally {
      setHintLoading(false);
    }
  }

  async function toggleRecording() {
    setError(null);
    hasTypedOrSpokenRef.current = true;
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Microphone recording is unavailable in this browser. Type your answer instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setLocalAudioUrl((prev) => {
          revokeObjectUrl(prev);
          return registerObjectUrl(blob);
        });
        setTranscribing(true);
        try {
          const csrf = await ensureCsrfToken();
          const form = new FormData();
          form.append('audio', blob, 'viva-answer.webm');
          const res = await fetch('/api/stt/english', {
            method: 'POST',
            credentials: 'include',
            headers: { 'x-csrf-token': csrf },
            body: form,
          });
          const json: unknown = await res.json();
          const parsed = SttResponseSchema.parse(json);
          setAnswerText((prev) => (prev ? `${prev} ${parsed.text}` : parsed.text));
        } catch {
          setError('Could not transcribe your audio. You can type or edit your answer below.');
        } finally {
          setTranscribing(false);
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError('Microphone permission denied. Type your answer below instead.');
    }
  }

  async function submitAnswer(timedOut = false) {
    if (!session || !activeQuestion || submitting) return;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
      setRecording(false);
    }
    setError(null);
    setSubmitting(true);
    try {
      const raw = await apiRequest<unknown>(`/api/viva/sessions/${session.id}/answer`, {
        method: 'POST',
        body: {
          answerTranscript: answerText.trim(),
          durationSeconds: Math.max(1, elapsedSeconds),
          timedOut,
        },
      });
      const resp = VivaAnswerResponseSchema.parse(raw);
      setLastAnswerResp(resp);
      setShowSkeleton(false);
      setPhase('feedback');
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Could not evaluate your answer.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRetryQuestion() {
    if (!session) return;
    setError(null);
    setSubmitting(true);
    try {
      const raw = await apiRequest<unknown>(`/api/viva/sessions/${session.id}/retry`, {
        method: 'POST',
      });
      const parsed = VivaRetryResponseSchema.parse(raw);
      setActiveQuestion(parsed.question);
      setSecondsLeft(parsed.question.durationSeconds);
      setElapsedSeconds(0);
      setAnswerText('');
      setHintText(null);
      setHintDemoLabel(null);
      hasTypedOrSpokenRef.current = false;
      setPhase('answering');
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Could not retry this question.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleNextQuestion() {
    if (!lastAnswerResp) return;
    const upcoming = lastAnswerResp.followupQuestion ?? lastAnswerResp.nextQuestion;
    if (!upcoming || lastAnswerResp.isSessionQuestionsComplete) {
      setPhase('rate_post');
      return;
    }
    setActiveQuestion(upcoming);
    setSecondsLeft(upcoming.durationSeconds);
    setElapsedSeconds(0);
    setAnswerText('');
    setHintText(null);
    setHintDemoLabel(null);
    hasTypedOrSpokenRef.current = false;
    setShowSkeleton(false);
    setPhase('answering');
  }

  async function handleCompleteSession() {
    if (!session) return;
    setError(null);
    setSubmitting(true);
    try {
      const raw = await apiRequest<unknown>(`/api/viva/sessions/${session.id}/complete`, {
        method: 'POST',
        body: { confidencePost },
      });
      const completed = VivaSessionSchema.parse(raw);
      setSession(completed);
      setPhase('summary');
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Could not save summary.');
    } finally {
      setSubmitting(false);
    }
  }

  if (authLoading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 text-sm text-ink-muted" role="status">
        Loading Dr. Arivu Viva Simulator…
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-3xl border border-line bg-surface p-6 text-center">
          <h1 className="text-xl font-bold text-teal-deep">Sign in to practice privately</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Dr. Arivu’s AI Viva Simulator is completely private and saves sessions only to your
            own account.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link
              to="/login"
              className="inline-flex min-h-11 items-center rounded-full bg-teal px-5 text-xs font-semibold text-on-teal hover:bg-teal-deep"
            >
              Sign in
            </Link>
            <Link
              to="/demo"
              className="inline-flex min-h-11 items-center rounded-full border border-teal px-5 text-xs font-semibold text-teal-deep hover:bg-paper"
            >
              Try Demo Circle
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const totalDuration = activeQuestion?.durationSeconds ?? 60;
  const pctRemaining = Math.max(0, Math.min(100, (secondsLeft / totalDuration) * 100));
  const isLowTime = secondsLeft <= 15;
  const glossaryTerms = currentTopic.glossary.map((g) => g.term);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Private solo practice · Dr. Arivu
          </p>
          <h1 className="mt-1 text-2xl font-bold text-teal-deep sm:text-3xl">
            AI Viva Simulator
          </h1>
        </div>
        {phase === 'answering' && canUseSpeechSynthesis() && (
          <button
            type="button"
            onClick={() => {
              const next = !voiceEnabled;
              setVoiceEnabled(next);
              if (!next) cancelSpeech();
            }}
            aria-pressed={voiceEnabled}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-4 text-xs font-semibold text-ink hover:border-teal"
          >
            {voiceEnabled ? <Volume2 className="h-4 w-4 text-teal" /> : <VolumeX className="h-4 w-4" />}
            {voiceEnabled ? 'Voice on' : 'Voice off'}
          </button>
        )}
      </div>

      {error && (
        <div
          className="rounded-xl border border-brick/50 bg-surface px-4 py-3 text-xs font-medium text-brick"
          role="alert"
        >
          {error}
        </div>
      )}

      {/* SETUP PHASE */}
      {phase === 'setup' && (
        <section className="space-y-5 rounded-3xl border border-line bg-surface p-5 sm:p-6">
          <div className="rounded-2xl border border-teal/30 bg-paper p-4 text-sm leading-relaxed text-ink">
            <p className="font-semibold text-teal-deep">Dr. Arivu says:</p>
            <p className="mt-1">
              “This is private. Nobody else, including your peers, can see this session. Practice
              calmly at your own pace and retry any question as often as you like.”
            </p>
          </div>

          {/* Question source switch: Syllabus topic vs Lab / project abstract */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-ink">Question source</p>
            <div className="inline-flex rounded-full border border-line bg-paper p-1" role="group" aria-label="Viva question source">
              <button
                type="button"
                onClick={() => setSourceKind('syllabus')}
                aria-pressed={sourceKind === 'syllabus'}
                className={`min-h-10 rounded-full px-4 text-xs font-semibold transition-colors ${
                  sourceKind === 'syllabus'
                    ? 'bg-teal text-on-teal'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Syllabus topic
              </button>
              <button
                type="button"
                onClick={() => setSourceKind('abstract')}
                aria-pressed={sourceKind === 'abstract'}
                className={`min-h-10 rounded-full px-4 text-xs font-semibold transition-colors ${
                  sourceKind === 'abstract'
                    ? 'bg-teal text-on-teal'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                My lab / project abstract
              </button>
            </div>
          </div>

          {sourceKind === 'abstract' ? (
            <div className="space-y-2">
              <label htmlFor="viva-abstract" className="text-xs font-semibold text-ink">
                Paste your lab experiment or mini-project abstract
              </label>
              <textarea
                id="viva-abstract"
                rows={4}
                maxLength={1200}
                value={customAbstract}
                onChange={(e) => setCustomAbstract(e.target.value)}
                placeholder="Paste your objective, method, components, and expected outcome (max 1,200 characters)…"
                className="w-full rounded-lg border border-line-strong bg-paper p-3 text-sm text-ink placeholder:text-ink-muted focus:border-teal"
              />
              <div className="flex items-center justify-between text-[11px] text-ink-muted">
                <span>AI-generated questions grounded in your abstract — verify with your faculty.</span>
                <span className="tabular-nums">{customAbstract.length}/1200</span>
              </div>
              <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
                <Select
                  label="Difficulty"
                  value={String(difficulty)}
                  onValueChange={(v) => setDifficulty(Number(v) as VivaDifficulty)}
                  options={[
                    { value: '1', label: 'Level 1 · Objective & define' },
                    { value: '2', label: 'Level 2 · Why & design choices' },
                    { value: '3', label: 'Level 3 · Testing & limitations' },
                  ]}
                  triggerClassName="bg-paper"
                />
                <Select
                  label="Questions"
                  value={String(questionCount)}
                  onValueChange={(v) => setQuestionCount(Number(v))}
                  options={[
                    { value: '3', label: '3 questions (~6 min)' },
                    { value: '5', label: '5 questions (~10 min)' },
                    { value: '7', label: '7 questions (~14 min)' },
                  ]}
                  triggerClassName="bg-paper"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select
                label="Regulation"
                value={regulation}
                onValueChange={(v) => setRegulation(v as Regulation)}
                options={[
                  { value: 'R2021', label: 'Anna Univ R2021' },
                  { value: 'R2025', label: 'Anna Univ R2025' },
                ]}
                triggerClassName="bg-paper"
              />
              <Select
                label="Subject"
                value={currentSubject.code}
                onValueChange={setSubjectCode}
                options={regulationSubjects.map((s) => ({
                  value: s.code,
                  label: `${s.code} — ${s.shortName}`,
                }))}
                triggerClassName="bg-paper"
              />

              <Select
                label="Unit"
                value={unitId}
                onValueChange={setUnitId}
                options={currentSubject.units.map((u) => ({
                  value: u.id,
                  label: `Unit ${u.unitNumber}: ${u.title}`,
                }))}
                triggerClassName="bg-paper"
              />

              <Select
                label="Topic"
                value={topicId}
                onValueChange={setTopicId}
                options={currentUnit.topics.map((t) => ({
                  value: t.id,
                  label: t.title,
                }))}
                className="sm:col-span-2"
                triggerClassName="bg-paper"
              />

              <Select
                label="Difficulty"
                value={String(difficulty)}
                onValueChange={(v) => setDifficulty(Number(v) as VivaDifficulty)}
                options={[
                  { value: '1', label: 'Level 1 · Define & example' },
                  { value: '2', label: 'Level 2 · Why & follow-ups (max 2)' },
                  { value: '3', label: 'Level 3 · Apply & follow-ups (max 2)' },
                ]}
                triggerClassName="bg-paper"
              />

              <Select
                label="Questions (approx. 10 min for 5)"
                value={String(questionCount)}
                onValueChange={(v) => setQuestionCount(Number(v))}
                options={[
                  { value: '3', label: '3 questions (~6 min)' },
                  { value: '5', label: '5 questions (~10 min)' },
                  { value: '7', label: '7 questions (~14 min)' },
                ]}
                triggerClassName="bg-paper"
              />
            </div>
          )}

          {/* Mode selector */}
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-ink">Choose practice mode</legend>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setMode('gentle')}
                aria-pressed={mode === 'gentle'}
                className={`rounded-2xl border p-4 text-left transition-colors ${
                  mode === 'gentle'
                    ? 'border-teal bg-paper'
                    : 'border-line bg-surface hover:border-line-strong'
                }`}
              >
                <p className="text-sm font-bold text-teal-deep">Gentle mode</p>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  Tamil-to-English Scaffolder available, plus a calm hint after ~8 seconds of
                  silence.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setMode('exam')}
                aria-pressed={mode === 'exam'}
                className={`rounded-2xl border p-4 text-left transition-colors ${
                  mode === 'exam'
                    ? 'border-teal bg-paper'
                    : 'border-line bg-surface hover:border-line-strong'
                }`}
              >
                <p className="text-sm font-bold text-teal-deep">Exam mode</p>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  No Scaffolder and strict timer. Closest to a real lab viva — moves on if time runs
                  out.
                </p>
              </button>
            </div>
          </fieldset>

          {/* Pre-session confidence */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-ink">
              How confident do you feel explaining this topic right now? ({confidencePre}/5)
            </p>
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setConfidencePre(val)}
                  aria-pressed={confidencePre === val}
                  className={`inline-flex h-11 min-w-11 items-center justify-center rounded-full border text-sm font-bold ${
                    confidencePre === val
                      ? 'border-teal bg-teal text-on-teal'
                      : 'border-line-strong bg-paper text-ink hover:border-teal'
                  }`}
                >
                  {val}
                </button>
              ))}
            </div>
          </div>

          <Button onClick={() => void startSession()} disabled={submitting} className="w-full sm:w-auto">
            {submitting ? 'Preparing Dr. Arivu…' : 'Start private viva'}
          </Button>
        </section>
      )}

      {/* ANSWERING PHASE */}
      {phase === 'answering' && session && activeQuestion && (
        <section className="space-y-5 rounded-3xl border border-line bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-line bg-paper px-3 py-1 font-semibold text-teal-deep">
                Q{activeQuestion.questionNumber}/{session.questionCount}
                {activeQuestion.isFollowup ? ` · Follow-up ${activeQuestion.followupNumber}/2` : ''}
              </span>
              <span
                className={
                  activeQuestion.isAiGenerated
                    ? 'rounded-full bg-amber-soft px-3 py-1 font-medium text-ink'
                    : 'rounded-full border border-line bg-paper px-3 py-1 font-medium text-ink-muted'
                }
              >
                {activeQuestion.sourceLabel}
              </span>
            </div>
            <span
              className={`inline-flex min-h-8 items-center rounded-full px-3 font-mono text-sm font-bold tabular-nums ${
                isLowTime ? 'bg-amber text-on-amber' : 'border border-line bg-paper text-teal-deep'
              }`}
              aria-live="polite"
            >
              {secondsLeft}s
            </span>
          </div>

          {/* Visual countdown bar */}
          <div className="h-2 w-full overflow-hidden rounded-full bg-paper" aria-hidden="true">
            <div
              className={`h-full transition-all duration-700 ${isLowTime ? 'bg-amber' : 'bg-teal'}`}
              style={{ width: `${pctRemaining}%` }}
            />
          </div>

          <div className="rounded-2xl border border-teal/30 bg-paper p-5">
            <p className="text-xs font-semibold text-teal">
              Dr. Arivu · {session.mode === 'gentle' ? 'Gentle mode' : 'Exam mode'}
            </p>
            <p
              className="mt-2 text-lg font-bold leading-snug text-teal-deep sm:text-xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {activeQuestion.questionText}
            </p>
          </div>

          {/* Gentle mode hint banner */}
          {session.mode === 'gentle' && hintText && (
            <div className="rounded-2xl border border-amber/60 bg-amber-soft p-4 text-xs leading-relaxed text-ink">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Lightbulb className="h-4 w-4" aria-hidden="true" />
                  Calm hint from Dr. Arivu
                </span>
                {hintDemoLabel && (
                  <span className="rounded-full bg-amber px-2 py-0.5 text-[11px] font-semibold text-on-amber">
                    {hintDemoLabel}
                  </span>
                )}
              </div>
              <p className="mt-1.5">{hintText}</p>
            </div>
          )}

          {/* Answer input */}
          <div className="space-y-3">
            <label htmlFor="viva-answer" className="sr-only">
              Your answer
            </label>
            <textarea
              id="viva-answer"
              rows={4}
              value={answerText}
              onChange={(e) => {
                hasTypedOrSpokenRef.current = true;
                setAnswerText(e.target.value);
              }}
              placeholder="Speak with the mic button or type your answer here in English…"
              className="w-full rounded-lg border border-line-strong bg-paper p-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-teal"
            />
            <p className="text-xs text-ink-muted">
              Zero server audio is stored — only your edited transcript stays in your private session.
            </p>
            {localAudioUrl && (
              <div className="space-y-1 rounded-xl border border-line bg-paper p-3">
                <p className="text-[11px] font-semibold text-teal-deep">
                  Local-only replay (cleared on logout / close, never uploaded)
                </p>
                <audio controls src={localAudioUrl} className="w-full" />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <Button onClick={() => void submitAnswer(false)} disabled={submitting || transcribing}>
                {submitting ? 'Evaluating…' : 'Submit answer'}
              </Button>
              <Button variant="outline" onClick={() => void toggleRecording()} disabled={transcribing}>
                {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                {transcribing ? 'Transcribing…' : recording ? 'Stop recording' : 'Answer by voice'}
              </Button>

              {session.mode === 'gentle' && (
                <>
                  <ScaffolderDrawer
                    subjectCode={session.subjectCode}
                    unitTitle={currentUnit.title}
                    topicTitle={session.topicTitle}
                    glossaryTerms={glossaryTerms}
                    onInsertStarter={(starter) => {
                      hasTypedOrSpokenRef.current = true;
                      setAnswerText((prev) => (prev ? `${prev} ${starter}` : starter));
                    }}
                  />
                  {!hintText && (
                    <Button
                      variant="outline"
                      onClick={() => void requestHint(false)}
                      disabled={hintLoading}
                    >
                      <Lightbulb className="h-4 w-4" aria-hidden="true" />
                      {hintLoading ? 'Thinking…' : 'Ask for a hint'}
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>
        </section>
      )}

      {/* MICRO-FEEDBACK PHASE */}
      {phase === 'feedback' && lastAnswerResp && (
        <div ref={feedbackRef}>
          <section className="space-y-5 rounded-3xl border border-line bg-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-bold text-teal-deep">Instant micro-feedback</h2>
              {lastAnswerResp.feedback.demoLabel && (
                <span className="rounded-full bg-amber px-3 py-1 text-xs font-semibold text-on-amber">
                  {lastAnswerResp.feedback.demoLabel}
                </span>
              )}
            </div>

            {lastAnswerResp.timedOutMoveOnMessage && (
              <p className="rounded-xl border border-line bg-paper px-4 py-3 text-xs text-ink">
                {lastAnswerResp.timedOutMoveOnMessage}
              </p>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-line bg-paper p-4">
                <p className="text-xs font-semibold text-ink-muted">Clarity</p>
                <p className="mt-1 text-2xl font-bold text-teal-deep">
                  {lastAnswerResp.feedback.clarityScore}/5
                </p>
              </div>
              <div className="rounded-2xl border border-line bg-paper p-4">
                <p className="text-xs font-semibold text-ink-muted">Structure</p>
                <p className="mt-1 text-2xl font-bold text-teal-deep">
                  {lastAnswerResp.feedback.structureScore}/5
                </p>
              </div>
            </div>

            {/* Key points checklist */}
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-teal-deep">Reference key points</h3>
              <ul className="space-y-1.5 text-xs">
                {lastAnswerResp.feedback.keyPointsHit.map((pt) => (
                  <li key={pt} className="flex items-start gap-2 text-ink">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal" aria-hidden="true" />
                    <span>{pt}</span>
                  </li>
                ))}
                {lastAnswerResp.feedback.keyPointsMissed.map((pt) => (
                  <li key={pt} className="flex flex-wrap items-start gap-2 text-ink-muted">
                    <Circle className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
                    <span>{pt}</span>
                    {session && (
                      <SaveToWordBankButton
                        term={pt}
                        subjectCode={session.subjectCode}
                        source="viva"
                      />
                    )}
                  </li>
                ))}
              </ul>
            </div>

            {/* Concrete suggestions */}
            <div className="space-y-1.5">
              <h3 className="text-sm font-bold text-teal-deep">Suggestions</h3>
              <ul className="space-y-1 text-xs leading-relaxed text-ink">
                {lastAnswerResp.feedback.suggestions.map((s) => (
                  <li key={s}>• {s}</li>
                ))}
              </ul>
            </div>

            {/* Collapsible model answer skeleton */}
            <div className="rounded-2xl border border-line bg-paper">
              <button
                type="button"
                onClick={() => setShowSkeleton((v) => !v)}
                aria-expanded={showSkeleton}
                className="flex min-h-11 w-full items-center justify-between px-4 text-xs font-semibold text-teal-deep"
              >
                <span>Model answer skeleton</span>
                {showSkeleton ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
              {showSkeleton && (
                <p className="border-t border-line px-4 py-3 text-xs leading-relaxed text-ink">
                  {lastAnswerResp.feedback.modelAnswerSkeleton}
                </p>
              )}
            </div>

            {/* Equal-weight buttons */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Button
                variant="outline"
                onClick={() => void handleRetryQuestion()}
                disabled={submitting}
                className="w-full"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Try this question again
              </Button>
              <Button onClick={handleNextQuestion} disabled={submitting} className="w-full">
                {lastAnswerResp.followupQuestion
                  ? 'Answer follow-up'
                  : lastAnswerResp.isSessionQuestionsComplete
                    ? 'See readiness summary'
                    : 'Next question'}
              </Button>
            </div>
          </section>
        </div>
      )}

      {/* POST-CONFIDENCE RATING */}
      {phase === 'rate_post' && (
        <section className="space-y-5 rounded-3xl border border-line bg-surface p-6 text-center">
          <h2 className="text-xl font-bold text-teal-deep">One last quick check</h2>
          <p className="text-sm text-ink-muted">
            How confident do you feel explaining this topic now? ({confidencePost}/5)
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {[1, 2, 3, 4, 5].map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setConfidencePost(val)}
                aria-pressed={confidencePost === val}
                className={`inline-flex h-12 min-w-12 items-center justify-center rounded-full border text-sm font-bold ${
                  confidencePost === val
                    ? 'border-teal bg-teal text-on-teal'
                    : 'border-line-strong bg-paper text-ink hover:border-teal'
                }`}
              >
                {val}
              </button>
            ))}
          </div>
          <Button onClick={() => void handleCompleteSession()} disabled={submitting}>
            {submitting ? 'Building summary…' : 'View Viva Readiness Summary'}
          </Button>
        </section>
      )}

      {/* READINESS SUMMARY */}
      {phase === 'summary' && session?.summary && (
        <section className="space-y-5 rounded-3xl border border-line bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-teal">Private summary · Saved to your history</p>
              <h2 className="mt-1 text-2xl font-bold text-teal-deep">Viva Readiness Summary</h2>
            </div>
            {session.summary.demoLabel && (
              <span className="rounded-full bg-amber px-3 py-1 text-xs font-semibold text-on-amber">
                {session.summary.demoLabel}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-line bg-paper p-4">
              <p className="text-xs font-semibold text-ink-muted">Avg. Clarity</p>
              <p className="mt-1 text-2xl font-bold text-teal-deep">
                {session.summary.avgClarity ?? '—'}/5
              </p>
            </div>
            <div className="rounded-2xl border border-line bg-paper p-4">
              <p className="text-xs font-semibold text-ink-muted">Avg. Structure</p>
              <p className="mt-1 text-2xl font-bold text-teal-deep">
                {session.summary.avgStructure ?? '—'}/5
              </p>
            </div>
            <div className="rounded-2xl border border-line bg-paper p-4">
              <p className="text-xs font-semibold text-ink-muted">Confidence</p>
              <p className="mt-1 text-2xl font-bold text-teal-deep">
                {session.summary.confidencePre} → {session.summary.confidencePost}
                <span className="ml-1.5 text-sm font-semibold text-teal">
                  ({session.summary.confidenceDelta >= 0 ? '+' : ''}
                  {session.summary.confidenceDelta})
                </span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-line bg-paper p-4">
              <h3 className="text-sm font-bold text-teal-deep">Strengths</h3>
              <ul ref={summaryListRef} className="mt-2 space-y-1.5 text-xs text-ink">
                {session.summary.strengths.map((s) => (
                  <li key={s}>• {s}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-line bg-paper p-4">
              <h3 className="text-sm font-bold text-teal-deep">2–3 focus areas</h3>
              <ul className="mt-2 space-y-1.5 text-xs text-ink">
                {session.summary.improvements.map((s) => (
                  <li key={s}>• {s}</li>
                ))}
              </ul>
            </div>
          </div>

          <p className="rounded-2xl border border-teal/30 bg-paper px-4 py-3 text-sm text-ink">
            {session.summary.recommendation}
          </p>

          <div className="flex flex-wrap gap-3">
            <Link
              to={`/match?subject=${session.subjectCode}`}
              className="inline-flex min-h-11 items-center rounded-full bg-teal px-5 text-xs font-semibold text-on-teal hover:bg-teal-deep"
            >
              Start a Speaking Circle on this unit
            </Link>
            <Button
              variant="outline"
              onClick={() => {
                setSession(null);
                setActiveQuestion(null);
                setLastAnswerResp(null);
                setPhase('setup');
              }}
            >
              Practice again
            </Button>
            <Link
              to="/history"
              className="inline-flex min-h-11 items-center rounded-full border border-line-strong bg-paper px-4 text-xs font-semibold text-ink hover:border-teal"
            >
              View private history
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}

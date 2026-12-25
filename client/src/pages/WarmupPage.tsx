import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mic, RefreshCw, Square, Volume2 } from 'lucide-react';
import {
  SttResponseSchema,
  WarmupPromptResponseSchema,
  WarmupSubmitResponseSchema,
  type WarmupPromptResponse,
  type WarmupSubmitResponse,
} from '@thunivu/shared';
import { StudyCircleRing } from '../components/StudyCircleRing.js';
import { Button } from '../components/ui/Button.js';
import { apiRequest, ApiRequestError, ensureCsrfToken } from '../lib/api.js';
import { useAuth } from '../lib/auth.js';
import { canUseSpeechSynthesis, speakEnglish } from '../lib/speech.js';

export function WarmupPage() {
  const { user, loading: authLoading } = useAuth();
  const [prompt, setPrompt] = useState<WarmupPromptResponse | null>(null);
  const [swapCount, setSwapCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [started, setStarted] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [answerText, setAnswerText] = useState('');
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<WarmupSubmitResponse | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const speechOk = canUseSpeechSynthesis();

  async function loadPrompt(offset = swapCount) {
    setLoading(true);
    setError(null);
    setResult(null);
    setStarted(false);
    setSecondsLeft(60);
    setAnswerText('');
    try {
      const raw = await apiRequest<unknown>(`/api/warmup/today?swap=${offset}`);
      setPrompt(WarmupPromptResponseSchema.parse(raw));
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Could not load warm-up prompt.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!user) return;
    void loadPrompt(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    if (!started || result) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [started, result]);

  useEffect(() => {
    return () => {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    };
  }, []);

  async function toggleRecording() {
    setError(null);
    if (!started) setStarted(true);
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Microphone recording is unavailable here. Type your 60-second answer below.');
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
        setTranscribing(true);
        try {
          const csrf = await ensureCsrfToken();
          const form = new FormData();
          form.append('audio', blob, 'warmup.webm');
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
          setError('Could not transcribe that clip. Please type or edit your answer.');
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

  async function handleSubmit() {
    if (!prompt || answerText.trim().length === 0) return;
    setError(null);
    setSubmitting(true);
    try {
      const raw = await apiRequest<unknown>('/api/warmup/submit', {
        method: 'POST',
        body: {
          promptId: prompt.promptId,
          subjectCode: prompt.subjectCode,
          answerText: answerText.trim(),
          durationSeconds: Math.max(1, 60 - secondsLeft),
        },
      });
      setResult(WarmupSubmitResponseSchema.parse(raw));
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Could not evaluate warm-up.');
    } finally {
      setSubmitting(false);
    }
  }

  if (authLoading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 text-sm text-ink-muted" role="status">
        Loading your 60-second warm-up…
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-2xl border border-line bg-surface p-6 text-center">
          <h1 className="text-xl font-bold text-teal-deep">60-Second Daily Warm-up</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Sign in to take a quiet 1-minute speaking warm-up and track your private practice count.
          </p>
          <div className="mt-4">
            <Link
              to="/login"
              className="inline-flex min-h-11 items-center rounded-full bg-teal px-5 text-xs font-semibold text-on-teal"
            >
              Sign in
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-teal">
            Private solo practice · {prompt ? `${prompt.recentCountThisWeek} this week` : 'No scores during turn'}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-teal-deep sm:text-3xl">
            60-Second Daily Warm-up
          </h1>
        </div>
        {prompt && !result && (
          <Button
            variant="outline"
            onClick={() => {
              const next = swapCount + 1;
              setSwapCount(next);
              void loadPrompt(next);
            }}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Swap prompt
          </Button>
        )}
      </div>

      {prompt?.demoNotice && (
        <div className="rounded-xl border border-amber/60 bg-amber-soft px-4 py-2.5 text-xs text-ink">
          <strong className="font-semibold">Demo response:</strong>{' '}
          {prompt.demoNotice.replace(/^Demo response:\s*/i, '')}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-brick/50 bg-surface px-4 py-3 text-xs text-brick" role="alert">
          {error}
        </div>
      )}

      {loading || !prompt ? (
        <div className="rounded-2xl border border-line bg-surface p-6 text-sm text-ink-muted" role="status">
          Preparing your prompt…
        </div>
      ) : result ? (
        <section className="space-y-5 rounded-3xl border border-line bg-surface p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold text-teal-deep">Warm-up complete</h2>
            {result.demoLabel && (
              <span className="rounded-full bg-amber px-3 py-1 text-xs font-semibold text-on-amber">
                {result.demoLabel}
              </span>
            )}
          </div>
          <p className="text-sm text-ink">{result.encouragement}</p>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-line bg-paper p-4">
              <p className="text-xs font-semibold text-ink-muted">Clarity</p>
              <p className="mt-1 text-2xl font-bold text-teal-deep">{result.clarityScore}/5</p>
            </div>
            <div className="rounded-2xl border border-line bg-paper p-4">
              <p className="text-xs font-semibold text-ink-muted">Structure</p>
              <p className="mt-1 text-2xl font-bold text-teal-deep">{result.structureScore}/5</p>
            </div>
            <div className="col-span-2 rounded-2xl border border-line bg-paper p-4 sm:col-span-1">
              <p className="text-xs font-semibold text-ink-muted">This week</p>
              <p className="mt-1 text-2xl font-bold text-teal-deep">{result.recentCountThisWeek}</p>
            </div>
          </div>

          <ul className="space-y-1.5 text-xs text-ink">
            {result.tips.map((tip) => (
              <li key={tip}>• {tip}</li>
            ))}
          </ul>

          <div className="flex flex-wrap gap-3">
            <Link
              to={`/match?subject=${prompt.subjectCode}`}
              className="inline-flex min-h-11 items-center rounded-full bg-teal px-5 text-xs font-semibold text-on-teal hover:bg-teal-deep"
            >
              Join a Speaking Circle
            </Link>
            <Link
              to={`/viva?subject=${prompt.subjectCode}`}
              className="inline-flex min-h-11 items-center rounded-full border border-teal px-5 text-xs font-semibold text-teal-deep hover:bg-paper"
            >
              Practice AI Viva
            </Link>
            <Button
              variant="outline"
              onClick={() => {
                const next = swapCount + 1;
                setSwapCount(next);
                void loadPrompt(next);
              }}
            >
              Another warm-up
            </Button>
          </div>
        </section>
      ) : (
        <div className="space-y-5">
          <StudyCircleRing
            topic={`${prompt.subjectCode} · Level ${prompt.level}`}
            roundLabel="Solo warm-up"
            secondsRemaining={secondsLeft}
            totalSeconds={60}
            speakerRoleLabel="Your minute"
            seatLabelYou="You (solo)"
            seatLabelLeft="No peer"
            seatLabelRight="Private"
          />

          <section className="space-y-4 rounded-3xl border border-line bg-surface p-5 sm:p-6">
            <p className="text-lg font-bold text-teal-deep" style={{ fontFamily: 'var(--font-display)' }}>
              {prompt.promptText}
            </p>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-ink-muted">Optional starter cues</p>
              <div className="flex flex-wrap gap-2">
                {prompt.starterCues.map((cue) => (
                  <button
                    key={cue}
                    type="button"
                    onClick={() => {
                      if (!started) setStarted(true);
                      if (speechOk) speakEnglish(cue);
                      setAnswerText((prev) => (prev ? `${prev} ` : `${cue.replace(/…$/, ' ')}`));
                    }}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-paper px-3 text-xs font-medium text-ink hover:border-teal"
                  >
                    {speechOk && <Volume2 className="h-3.5 w-3.5 text-teal" aria-hidden="true" />}
                    “{cue}”
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={3}
              value={answerText}
              onChange={(e) => {
                if (!started) setStarted(true);
                setAnswerText(e.target.value);
              }}
              placeholder="Tap the mic or start typing — zero scores are shown until you finish."
              className="w-full rounded-lg border border-line-strong bg-paper p-3 text-sm text-ink placeholder:text-ink-muted focus:border-teal"
            />

            <div className="flex flex-wrap gap-2.5">
              {!started && (
                <Button variant="outline" onClick={() => setStarted(true)}>
                  Start 60s timer
                </Button>
              )}
              <Button variant="outline" onClick={() => void toggleRecording()} disabled={transcribing}>
                {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                {transcribing ? 'Transcribing…' : recording ? 'Stop' : 'Speak'}
              </Button>
              <Button
                onClick={() => void handleSubmit()}
                disabled={submitting || transcribing || answerText.trim().length === 0}
              >
                {submitting ? 'Checking…' : 'Finish warm-up'}
              </Button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

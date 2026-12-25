import { Drawer } from '@base-ui/react/drawer';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Eye, EyeOff, Mic, Square, Volume2, X } from 'lucide-react';
import {
  ScaffoldResponseSchema,
  SttResponseSchema,
  type ScaffoldResponse,
} from '@thunivu/shared';
import { apiRequest, ApiRequestError, ensureCsrfToken } from '../lib/api.js';
import { cancelSpeech, canUseSpeechSynthesis, speakEnglish } from '../lib/speech.js';
import { SaveToWordBankButton } from './SaveToWordBankButton.js';
import { Button } from './ui/Button.js';

interface ScaffolderDrawerProps {
  subjectCode?: string;
  unitTitle?: string;
  topicTitle?: string;
  glossaryTerms?: string[];
  /** When true (e.g. /demo with no login), uses local mock scaffold labelled "Demo response". */
  demoOnly?: boolean;
  onInsertStarter?: (starter: string) => void;
}

export function ScaffolderDrawer({
  subjectCode,
  unitTitle,
  topicTitle,
  glossaryTerms,
  demoOnly = false,
  onInsertStarter,
}: ScaffolderDrawerProps) {
  const [tamilText, setTamilText] = useState('');
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [confirmMode, setConfirmMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [hideTamil, setHideTamil] = useState(false);
  const [result, setResult] = useState<ScaffoldResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resultRef] = useAutoAnimate<HTMLDivElement>();

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const speechSupported = canUseSpeechSynthesis();

  useEffect(() => () => {
    cancelSpeech();
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  }, []);

  function buildLocalDemoScaffold(): ScaffoldResponse {
    const terms =
      glossaryTerms && glossaryTerms.length >= 3
        ? glossaryTerms.slice(0, 6)
        : ['concept', 'principle', 'example', 'limit'];
    return {
      outline: [
        `Introduce ${topicTitle ?? subjectCode ?? 'this concept'} in one simple sentence.`,
        `Explain the main relationship using ${terms[0]} and ${terms[1]}.`,
        'Add one practical lab or everyday example.',
        'Wrap up with one short closing line.',
      ],
      key_terms: terms,
      sentence_starters: [
        'The main idea behind this is…',
        `First, we look at ${terms[0]}.`,
        'In a real engineering setup, this happens when…',
        'So, in simple words…',
      ],
      // Draft Tamil cue — review with a native speaker before pilot.
      tamil_gloss:
        'முதலில் மையக் கருத்தைச் சொல்லுங்கள்; பிறகு ஒரு எடுத்துக்காட்டுடன் சுருக்கமாக முடியுங்கள்.',
      mode: 'mock',
      modelUsed: 'demo-local-fallback',
      demoLabel: 'Demo response',
      tamilNeedsNativeReview: true,
    };
  }

  async function toggleRecording() {
    setError(null);
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }

    if (demoOnly) {
      setTranscribing(true);
      setTimeout(() => {
        setTamilText('மின்னழுத்தம் அதிகமானால் மின்னோட்டமும் அதிகரிக்கும், மின்தடை தடுக்கும்.');
        setConfirmMode(true);
        setTranscribing(false);
      }, 350);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Voice recording is unavailable in this browser. Type your Tamil thought instead.');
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
          form.append('audio', blob, 'tamil.webm');
          const res = await fetch('/api/stt/tamil', {
            method: 'POST',
            credentials: 'include',
            headers: { 'x-csrf-token': csrf },
            body: form,
          });
          const json: unknown = await res.json();
          const parsed = SttResponseSchema.parse(json);
          setTamilText(parsed.text);
          setConfirmMode(true);
        } catch {
          setError('Could not transcribe that clip. Please type or edit your Tamil thought.');
        } finally {
          setTranscribing(false);
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError('Microphone permission denied. Type your Tamil or Tanglish thought instead.');
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (tamilText.trim().length < 2) {
      setError('Type or record a short Tamil or Tanglish thought first.');
      return;
    }
    setLoading(true);
    setConfirmMode(false);
    try {
      if (demoOnly) {
        await new Promise((r) => setTimeout(r, 250));
        setResult(buildLocalDemoScaffold());
        return;
      }
      const raw = await apiRequest<unknown>('/api/scaffolder', {
        method: 'POST',
        body: {
          tamilText: tamilText.trim(),
          subjectCode,
          unitTitle,
          topicTitle,
          glossaryTerms,
        },
      });
      setResult(ScaffoldResponseSchema.parse(raw));
    } catch (err) {
      setError(
        err instanceof ApiRequestError ? err.message : 'Could not organize your thoughts right now.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Drawer.Root>
      <Drawer.Trigger className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-teal bg-surface px-4 text-xs font-semibold text-teal-deep hover:bg-paper">
        Need help <span className="font-normal" lang="ta" style={{ fontFamily: 'var(--font-tamil)' }}>தமிழ்</span>
      </Drawer.Trigger>
      <Drawer.Portal>
        <Drawer.Backdrop className="fixed inset-0 z-40 bg-ink/40" />
        <Drawer.Viewport className="fixed inset-x-0 bottom-0 z-50 flex justify-center p-2 sm:p-4">
          <Drawer.Popup className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-line-strong bg-surface p-5 text-ink">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line-strong" aria-hidden="true" />
            <Drawer.Content className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <Drawer.Title
                    className="text-lg font-bold text-teal-deep"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Bilingual Thought Scaffolder
                  </Drawer.Title>
                  <Drawer.Description className="text-xs text-ink-muted">
                    Type or say your idea in Tamil/Tanglish to get quick English speaking cues.
                  </Drawer.Description>
                </div>
                <Drawer.Close
                  aria-label="Close scaffolder"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-paper text-ink"
                >
                  <X className="h-4 w-4" />
                </Drawer.Close>
              </div>

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
                <textarea
                  rows={2}
                  value={tamilText}
                  onChange={(e) => setTamilText(e.target.value)}
                  lang="ta"
                  style={{ fontFamily: 'var(--font-tamil)' }}
                  placeholder="தமிழில் அல்லது Tanglish-இல் 1–2 வாக்கியங்கள்…"
                  className="w-full rounded-lg border border-line-strong bg-paper p-3 text-sm text-ink placeholder:text-ink-muted focus:border-teal"
                />

                {confirmMode && (
                  <p className="rounded-lg border border-amber/60 bg-amber-soft px-3 py-2 text-xs text-ink">
                    Edit the recognized Tamil/Tanglish text above if needed, then tap{' '}
                    <strong>Organize thoughts</strong>.
                  </p>
                )}

                {error && (
                  <p className="rounded-lg border border-brick/40 bg-paper px-3 py-2 text-xs text-brick" role="alert">
                    {error}
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={loading || transcribing}>
                    {loading ? 'Organizing your thoughts…' : 'Organize thoughts'}
                  </Button>
                  <Button variant="outline" onClick={() => void toggleRecording()} disabled={transcribing}>
                    {recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                    {transcribing ? 'Transcribing…' : recording ? 'Stop clip' : 'Speak Tamil (10–20s)'}
                  </Button>
                </div>
              </form>

              <div ref={resultRef} className="space-y-3">
                {result && (
                  <div className="space-y-3 rounded-2xl border border-line bg-paper p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {result.demoLabel ? (
                        <span className="inline-flex min-h-7 items-center rounded-full bg-amber px-2.5 text-xs font-semibold text-on-amber">
                          {result.demoLabel}
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-teal">English speaking cues</span>
                      )}
                      <button
                        type="button"
                        onClick={() => setHideTamil((v) => !v)}
                        aria-pressed={hideTamil}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3 text-xs font-semibold text-ink hover:border-teal"
                      >
                        {hideTamil ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                        {hideTamil ? 'Show Tamil' : 'Hide Tamil'}
                      </button>
                    </div>

                    {!hideTamil && (
                      <p
                        lang="ta"
                        style={{ fontFamily: 'var(--font-tamil)' }}
                        className="rounded-xl border border-line bg-surface px-3 py-2 text-xs leading-relaxed text-ink"
                      >
                        {result.tamil_gloss}
                      </p>
                    )}

                    <div>
                      <p className="mb-1.5 text-xs font-semibold text-teal-deep">Outline</p>
                      <ol className="space-y-1 text-xs leading-relaxed text-ink">
                        {result.outline.map((item, idx) => (
                          <li key={idx}>
                            {idx + 1}. {item}
                          </li>
                        ))}
                      </ol>
                    </div>

                    <div>
                      <p className="mb-1.5 text-xs font-semibold text-teal-deep">Key terms</p>
                      <div className="flex flex-wrap gap-1.5">
                        {result.key_terms.map((term) => (
                          <span
                            key={term}
                            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs font-medium text-ink"
                          >
                            {term}
                            <SaveToWordBankButton
                              term={term}
                              subjectCode={subjectCode}
                              source="scaffolder"
                              hidden={demoOnly}
                            />
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-teal-deep">Sentence starters</p>
                      {result.sentence_starters.map((starter) => (
                        <div
                          key={starter}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2"
                        >
                          <span className="text-xs text-ink">“{starter}”</span>
                          <div className="flex items-center gap-1.5">
                            {speechSupported && (
                              <button
                                type="button"
                                onClick={() => speakEnglish(starter)}
                                className="inline-flex min-h-8 items-center gap-1 rounded-full border border-line px-2.5 text-xs font-medium text-ink hover:border-teal"
                              >
                                <Volume2 className="h-3 w-3" aria-hidden="true" />
                                Hear it
                              </button>
                            )}
                            {onInsertStarter && (
                              <Drawer.Close
                                onClick={() => onInsertStarter(starter.replace(/…$/, ' '))}
                                className="inline-flex min-h-8 items-center rounded-full border border-teal px-2.5 text-xs font-semibold text-teal-deep"
                              >
                                Use
                              </Drawer.Close>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

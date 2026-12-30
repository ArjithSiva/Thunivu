import { Drawer } from '@base-ui/react/drawer';
import { FileText, Mic, ShieldCheck, Square, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import {
  MINUTES_MAX_CHUNK_DURATION_SECONDS,
  SOCKET_EVENTS,
  type MinutesStatePayload,
} from '@thunivu/shared';
import { ensureCsrfToken } from '../lib/api.js';
import { useI18n } from '../lib/i18n.js';
import { Button } from './ui/Button.js';

const CYCLE_MS = 25_000; // Rotating full-file cycles so every chunk has valid container headers
const MIN_BLOB_BYTES = 1024; // Skip empty/tiny silent blobs

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return 'audio/webm';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return 'audio/webm';
}

function extensionForMime(mime: string): string {
  if (mime.includes('mp4')) return 'm4a';
  if (mime.includes('ogg')) return 'ogg';
  return 'webm';
}

function computeHasAudibleEnergy(
  analyser: AnalyserNode | null,
  buffer: Uint8Array<ArrayBuffer> | null,
): boolean {
  if (!analyser || !buffer) return true;
  analyser.getByteTimeDomainData(buffer);
  let sumSq = 0;
  for (let i = 0; i < buffer.length; i += 1) {
    const centered = (buffer[i]! - 128) / 128;
    sumSq += centered * centered;
  }
  const rms = Math.sqrt(sumSq / buffer.length);
  return rms > 0.01;
}

interface MinutesBoxBarProps {
  roomId: string;
  yourSessionPeerId: string;
  socketRef: React.RefObject<Socket | null>;
  minutesState: MinutesStatePayload | null;
  textOnlyMode: boolean;
}

/**
 * Consented Minutes Box control bar.
 * - Off by default; starts ONLY when every participant consents.
 * - Uses its own isolated mic track clone so stopping/unmounting NEVER touches the LiveKit call mic.
 * - Rotates start/stop MediaRecorder cycles so every uploaded chunk is a complete audio container.
 * - Zero pulsing dots or edge accent strips (uniform 1px border-brick + crisp icon).
 */
export function MinutesBoxBar({
  roomId,
  yourSessionPeerId,
  socketRef,
  minutesState,
  textOnlyMode,
}: MinutesBoxBarProps) {
  const { t } = useI18n();
  const [infoOpen, setInfoOpen] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const status = minutesState?.status ?? 'off';
  const youConsented = Boolean(
    minutesState?.consentedPeerIds.includes(yourSessionPeerId),
  );
  const consentedCount = minutesState?.consentedCount ?? 0;
  const totalHumans = minutesState?.totalHumans ?? 0;

  const activeRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const cycleTimerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sampleBufRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const hadSoundInCycleRef = useRef(false);
  const energyIntervalRef = useRef<number | null>(null);
  const abortSetRef = useRef<Set<AbortController>>(new Set());

  const cleanupCapture = useCallback(() => {
    activeRef.current = false;
    if (cycleTimerRef.current !== null) {
      window.clearTimeout(cycleTimerRef.current);
      cycleTimerRef.current = null;
    }
    if (energyIntervalRef.current !== null) {
      window.clearInterval(energyIntervalRef.current);
      energyIntervalRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.ondataavailable = null;
        recorderRef.current.onstop = null;
        recorderRef.current.stop();
      } catch {
        // ignore stop race
      }
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    sampleBufRef.current = null;
    for (const controller of abortSetRef.current) {
      controller.abort();
    }
    abortSetRef.current.clear();
  }, []);

  const uploadChunk = useCallback(
    async (blob: Blob, mimeType: string, durationSeconds: number, hadAudibleSignal: boolean) => {
      if (!activeRef.current) return;
      if (blob.size < MIN_BLOB_BYTES) return;
      if (!hadAudibleSignal) return;

      const controller = new AbortController();
      abortSetRef.current.add(controller);
      setUploading(true);
      try {
        const csrf = await ensureCsrfToken();
        if (!activeRef.current) return;
        const form = new FormData();
        form.append('audio', blob, `minutes-chunk.${extensionForMime(mimeType)}`);
        form.append(
          'durationSeconds',
          String(Math.min(MINUTES_MAX_CHUNK_DURATION_SECONDS, Math.max(1, durationSeconds))),
        );
        const res = await fetch(`/api/minutes/rooms/${encodeURIComponent(roomId)}/chunk`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'x-csrf-token': csrf },
          body: form,
          signal: controller.signal,
        });
        if (res.status === 409) {
          // Server stopped/paused mid-flight — halt capture immediately.
          cleanupCapture();
        } else if (res.status === 400 || res.status === 415) {
          // Browser emitted an unsupported fallback MIME type — stop retrying every cycle.
          setCaptureError("This browser's audio format isn't supported for Minutes Box.");
          cleanupCapture();
        }
      } catch {
        // Quietly skip transient network glitches without disrupting the live circle.
      } finally {
        abortSetRef.current.delete(controller);
        setUploading(abortSetRef.current.size > 0);
      }
    },
    [roomId, cleanupCapture],
  );

  useEffect(() => {
    const shouldCapture = status === 'active' && !textOnlyMode;
    if (!shouldCapture) {
      cleanupCapture();
      return;
    }
    if (activeRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setCaptureError('Audio capture is unavailable in this browser.');
      return;
    }

    let cancelled = false;
    activeRef.current = true;
    setCaptureError(null);

    const startCycle = () => {
      if (cancelled || !activeRef.current || !streamRef.current) return;
      const mimeType = pickSupportedAudioMime();
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(streamRef.current, { mimeType });
      } catch {
        try {
          recorder = new MediaRecorder(streamRef.current);
        } catch {
          setCaptureError('Could not start audio recorder for Minutes Box.');
          cleanupCapture();
          return;
        }
      }

      const actualMime = recorder.mimeType || mimeType;
      const chunks: Blob[] = [];
      const startedAt = Date.now();
      // Bypass silence gate when AudioContext is missing or suspended (e.g., iOS Safari).
      hadSoundInCycleRef.current =
        !audioCtxRef.current || audioCtxRef.current.state !== 'running';

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = () => {
        if (cancelled || !activeRef.current) return;
        const durationSec = Math.round((Date.now() - startedAt) / 1000);
        const blob = new Blob(chunks, { type: actualMime });
        const hadSignal =
          hadSoundInCycleRef.current ||
          !audioCtxRef.current ||
          audioCtxRef.current.state !== 'running';
        void uploadChunk(blob, actualMime, durationSec, hadSignal);
        startCycle();
      };

      recorderRef.current = recorder;
      recorder.start();

      cycleTimerRef.current = window.setTimeout(() => {
        if (recorderRef.current === recorder && recorder.state === 'recording') {
          recorder.stop();
        }
      }, CYCLE_MS);
    };

    void navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((rawStream) => {
        if (cancelled || !activeRef.current) {
          rawStream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        // Clone audio tracks so Minutes Box has its own isolated track lifecycle
        // and never mutes or terminates the LiveKit call microphone.
        const isolated = new MediaStream(rawStream.getAudioTracks().map((tr) => tr.clone()));
        rawStream.getTracks().forEach((tr) => tr.stop());
        streamRef.current = isolated;

        try {
          const ctx = new AudioContext();
          if (ctx.state === 'suspended') {
            void ctx.resume().catch(() => undefined);
          }
          const source = ctx.createMediaStreamSource(isolated);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          audioCtxRef.current = ctx;
          analyserRef.current = analyser;
          sampleBufRef.current = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
          energyIntervalRef.current = window.setInterval(() => {
            if (!audioCtxRef.current || audioCtxRef.current.state !== 'running') {
              hadSoundInCycleRef.current = true;
              return;
            }
            if (computeHasAudibleEnergy(analyserRef.current, sampleBufRef.current)) {
              hadSoundInCycleRef.current = true;
            }
          }, 500);
        } catch {
          // If Web Audio energy check is unavailable, fall back to uploading non-empty chunks.
          hadSoundInCycleRef.current = true;
        }

        startCycle();
      })
      .catch(() => {
        if (!cancelled) {
          setCaptureError('Microphone permission is needed to contribute to Minutes Box.');
          cleanupCapture();
        }
      });

    return () => {
      cancelled = true;
      cleanupCapture();
    };
  }, [status, textOnlyMode, cleanupCapture, uploadChunk]);

  function handleConsentToggle(nextConsent: boolean) {
    socketRef.current?.emit(SOCKET_EVENTS.MINUTES_CONSENT_UPDATE, {
      roomId,
      consent: nextConsent,
    });
  }

  function handleStop() {
    cleanupCapture();
    socketRef.current?.emit(SOCKET_EVENTS.MINUTES_STOP, { roomId });
  }

  return (
    <section
      aria-label="Minutes Box privacy and consent"
      className={
        status === 'active'
          ? 'rounded-2xl border border-brick bg-surface px-4 py-3 text-xs'
          : 'rounded-2xl border border-line bg-surface px-4 py-3 text-xs'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2" aria-live="polite">
          {status === 'active' ? (
            <span className="inline-flex min-h-7 items-center gap-1.5 rounded-full border border-brick bg-paper px-3 font-semibold text-brick">
              <Mic className="h-3.5 w-3.5" aria-hidden="true" />
              {t('minutes.active')}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-semibold text-teal-deep">
              <FileText className="h-4 w-4 text-teal" aria-hidden="true" />
              {t('minutes.title')}
            </span>
          )}

          <span className="text-ink-muted">
            {status === 'off' && t('minutes.offHint')}
            {status === 'awaiting_consent' && `${consentedCount} / ${totalHumans} agreed`}
            {status === 'active' &&
              (textOnlyMode
                ? 'Active (text-only mode: your mic is not captured)'
                : uploading
                  ? 'Processing temporary audio…'
                  : 'Audio is deleted right after transcription')}
            {status === 'paused' &&
              (minutesState?.pauseReason ?? 'Paused until everyone consents again.')}
            {status === 'stopped' &&
              `Stopped${minutesState?.stoppedByDisplayName ? ` by ${minutesState.stoppedByDisplayName}` : ''}. No new audio is captured.`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setInfoOpen(true)}
            className="inline-flex min-h-9 items-center gap-1 rounded-full border border-line-strong bg-paper px-3 text-xs font-medium text-ink hover:border-teal"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-teal" aria-hidden="true" />
            Privacy
          </button>

          {status === 'active' ? (
            <Button variant="danger" onClick={handleStop} className="min-h-9 px-3.5 text-xs">
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              {t('minutes.stop')}
            </Button>
          ) : (
            <Button
              variant={youConsented ? 'outline' : 'primary'}
              onClick={() => handleConsentToggle(!youConsented)}
              className="min-h-9 px-3.5 text-xs"
            >
              {youConsented ? 'Withdraw consent' : t('minutes.optIn')}
            </Button>
          )}
        </div>
      </div>

      {captureError && (
        <p className="mt-2 rounded-lg border border-brick/40 bg-paper px-3 py-1.5 text-xs text-brick" role="alert">
          {captureError}
        </p>
      )}

      <Drawer.Root open={infoOpen} onOpenChange={setInfoOpen}>
        <Drawer.Portal>
          <Drawer.Backdrop className="fixed inset-0 z-40 bg-ink/40" />
          <Drawer.Popup className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-lg rounded-t-2xl border border-line bg-surface p-5 text-ink">
            <div className="flex items-start justify-between gap-3">
              <Drawer.Title className="inline-flex items-center gap-2 text-base font-bold text-teal-deep">
                <ShieldCheck className="h-4 w-4 text-teal" aria-hidden="true" />
                How Minutes Box protects you
              </Drawer.Title>
              <button
                type="button"
                onClick={() => setInfoOpen(false)}
                aria-label="Close privacy details"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-paper text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-ink-muted">
              <li>LiveKit calls never record audio.</li>
              <li>
                Minutes Box is <strong className="text-ink">off by default</strong> and starts only
                when every participant gives consent.
              </li>
              <li>
                Short audio clips are transcribed in memory on our server and{' '}
                <strong className="text-ink">deleted immediately after transcription</strong>. No
                audio is saved.
              </li>
              <li>
                Anyone can tap <strong className="text-ink">Stop</strong> at any time to halt new
                capture immediately. Already-consented clips stay only for your end-of-session
                summary unless you delete it.
              </li>
              <li>
                If someone new joins or reconnects, capture{' '}
                <strong className="text-ink">pauses automatically</strong> until everyone consents
                again.
              </li>
              <li>
                Summaries contain <strong className="text-ink">no scores, rankings, or streaks</strong>,
                expire after 90 days, and can be deleted anytime without affecting anyone else’s
                copy.
              </li>
            </ul>
            <div className="mt-4 flex justify-end">
              <Button variant="outline" onClick={() => setInfoOpen(false)}>
                Got it
              </Button>
            </div>
          </Drawer.Popup>
        </Drawer.Portal>
      </Drawer.Root>
    </section>
  );
}

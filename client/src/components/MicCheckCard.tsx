import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Volume2, VolumeX } from 'lucide-react';
import { Button } from './ui/Button.js';
import { Checkbox } from './ui/Checkbox.js';

interface MicCheckCardProps {
  textOnly: boolean;
  onTextOnlyChange: (value: boolean) => void;
  muteChimes: boolean;
  onMuteChimesChange: (value: boolean) => void;
}

export function MicCheckCard({
  textOnly,
  onTextOnlyChange,
  muteChimes,
  onMuteChimesChange,
}: MicCheckCardProps) {
  const [testing, setTesting] = useState(false);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  function stopTest() {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setTesting(false);
    setLevel(0);
  }

  useEffect(() => () => stopTest(), []);

  async function startMicCheck() {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone access is not available in this browser. You can join text-only.');
      onTextOnlyChange(true);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      setTesting(true);

      const tick = () => {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((sum, v) => sum + v, 0) / Math.max(1, data.length);
        setLevel(Math.min(100, Math.round((avg / 128) * 100)));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      setError('Microphone permission was denied. You can still join text-only.');
      onTextOnlyChange(true);
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-teal-deep">Audio & mic check</h2>
          <p className="text-xs text-ink-muted">Audio only, never recorded. Text-only is always welcome.</p>
        </div>
        <button
          type="button"
          onClick={() => onMuteChimesChange(!muteChimes)}
          aria-pressed={muteChimes}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line bg-paper px-3 text-xs font-semibold text-ink hover:border-teal"
        >
          {muteChimes ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          {muteChimes ? 'Chimes off' : 'Chimes on'}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-brick/40 bg-paper px-3 py-2 text-xs text-brick" role="alert">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="outline"
          onClick={() => (testing ? stopTest() : void startMicCheck())}
          disabled={textOnly}
        >
          {testing ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          {testing ? 'Stop mic test' : 'Test microphone'}
        </Button>

        <div className="rounded-full border border-line bg-paper px-4">
          <Checkbox
            id="mic-text-only"
            checked={textOnly}
            onCheckedChange={(checked) => {
              if (checked) stopTest();
              onTextOnlyChange(checked);
            }}
            className="items-center py-0 font-semibold"
          >
            Join text-only (no mic)
          </Checkbox>
        </div>
      </div>

      {!textOnly && (
        <div className="space-y-1">
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-paper border border-line">
            <div
              className="h-full bg-teal transition-all"
              style={{ width: `${level}%` }}
            />
          </div>
          <p className="text-xs text-ink-muted">
            {testing ? 'Speak a short sentence to verify your mic level.' : 'Optional quick check before joining.'}
          </p>
        </div>
      )}
    </div>
  );
}

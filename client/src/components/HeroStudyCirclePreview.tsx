import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useLowData } from '../lib/lowData.js';
import { cn } from '../lib/utils.js';

interface RoundTopic {
  topic: string;
  label: string;
}

interface PreviewTurn {
  seatIndex: 0 | 1 | 2;
  speaker: string;
  roleLabel: string;
  durationSeconds: number;
}

const ROUNDS: RoundTopic[] = [
  { topic: "Ohm's law", label: 'Round 1 / 3' },
  { topic: "Hooke's law", label: 'Round 2 / 3' },
  { topic: 'Python loops', label: 'Round 3 / 3' },
];

const TURNS: PreviewTurn[] = [
  { seatIndex: 0, speaker: 'You · CircuitTiger', roleLabel: 'Explainer turn', durationSeconds: 8 },
  { seatIndex: 1, speaker: 'BridgeWave', roleLabel: 'Questioner turn', durationSeconds: 7 },
  { seatIndex: 2, speaker: 'OhmSpark', roleLabel: 'Summarizer turn', durationSeconds: 6 },
];

export function HeroStudyCirclePreview() {
  const { lowData } = useLowData();
  const prefersReduced = useReducedMotion();
  const [pageVisible, setPageVisible] = useState(
    typeof document !== 'undefined' ? document.visibilityState === 'visible' : true,
  );

  const [roundIdx, setRoundIdx] = useState(0);
  const [turnIdx, setTurnIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(TURNS[0]!.durationSeconds);
  const [transitioning, setTransitioning] = useState(false);

  const paused = lowData || Boolean(prefersReduced) || !pageVisible;

  useEffect(() => {
    const onVisibility = () => {
      setPageVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (paused) return;

    if (transitioning) {
      const nextTurnTimer = window.setTimeout(() => {
        const nextTurnIdx = (turnIdx + 1) % TURNS.length;
        setTurnIdx(nextTurnIdx);
        if (nextTurnIdx === 0) {
          setRoundIdx((prev) => (prev + 1) % ROUNDS.length);
        }
        setSecondsLeft(TURNS[nextTurnIdx]!.durationSeconds);
        setTransitioning(false);
      }, 900);
      return () => window.clearTimeout(nextTurnTimer);
    }

    const tick = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(tick);
          setTransitioning(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(tick);
  }, [paused, transitioning, turnIdx]);

  const currentRound = ROUNDS[roundIdx]!;
  const currentTurn = TURNS[turnIdx]!;

  const radius = 80;
  const circumference = 2 * Math.PI * radius;
  const ratio = transitioning
    ? 0
    : Math.max(0, Math.min(1, secondsLeft / currentTurn.durationSeconds));
  const dashOffset = circumference * (1 - ratio);
  const isLow = !transitioning && secondsLeft <= 3;

  const minutes = Math.floor(secondsLeft / 60);
  const seconds = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="rounded-3xl border border-line bg-surface p-5 sm:p-6">
      <div className="mb-5 flex items-center justify-between gap-2">
        <AnimatePresence mode="wait">
          <motion.span
            key={currentRound.topic}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.22 }}
            className="inline-flex min-h-7 items-center rounded-full bg-amber px-3 text-xs font-semibold text-on-amber"
          >
            {currentRound.topic}
          </motion.span>
        </AnimatePresence>
        <AnimatePresence mode="wait">
          <motion.span
            key={currentRound.label}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="text-xs font-medium text-ink-muted"
          >
            {currentRound.label}
          </motion.span>
        </AnimatePresence>
      </div>

      {/* Decorative preview: aria-live="off" so screen readers are never spammed every second */}
      <div
        className="relative mx-auto flex h-72 w-full max-w-[290px] items-center justify-center py-6"
        aria-live="off"
      >
        <svg className="h-52 w-52 -rotate-90 sm:h-56 sm:w-56" viewBox="0 0 200 200" aria-hidden="true">
          <circle
            cx="100"
            cy="100"
            r={radius}
            fill="none"
            className="stroke-line"
            strokeWidth="10"
          />
          <circle
            cx="100"
            cy="100"
            r={radius}
            fill="none"
            className={cn(
              'transition-all duration-900 ease-linear',
              isLow ? 'stroke-amber' : 'stroke-teal',
            )}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
        </svg>

        <div className="absolute flex flex-col items-center text-center">
          <div className="relative flex h-11 items-center justify-center overflow-hidden">
            <AnimatePresence mode="wait">
              <motion.span
                key={`${roundIdx}-${turnIdx}-${secondsLeft}-${transitioning ? 't' : 'r'}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="text-4xl font-bold tabular-nums text-teal-deep"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {transitioning ? '0:00' : `${minutes}:${seconds}`}
              </motion.span>
            </AnimatePresence>
          </div>
          <AnimatePresence mode="wait">
            <motion.span
              key={transitioning ? 'next' : currentTurn.roleLabel}
              initial={{ opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -3 }}
              transition={{ duration: 0.2 }}
              className="mt-0.5 text-xs font-medium text-ink-muted"
            >
              {transitioning ? 'Next turn…' : currentTurn.roleLabel}
            </motion.span>
          </AnimatePresence>
        </div>

        {/* Top seat */}
        <div
          className={cn(
            'absolute top-0 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-3.5 py-1 text-xs transition-all duration-300',
            currentTurn.seatIndex === 0 && !transitioning
              ? 'border-[1.5px] border-teal bg-surface font-semibold text-teal-deep'
              : 'border border-line bg-paper font-medium text-ink-muted',
          )}
        >
          {TURNS[0]!.speaker}
        </div>

        {/* Bottom-left seat */}
        <div
          className={cn(
            'absolute bottom-0 left-1 whitespace-nowrap rounded-full px-3 py-1 text-xs transition-all duration-300',
            currentTurn.seatIndex === 1 && !transitioning
              ? 'border-[1.5px] border-teal bg-surface font-semibold text-teal-deep'
              : 'border border-line bg-paper font-medium text-ink-muted',
          )}
        >
          {TURNS[1]!.speaker}
        </div>

        {/* Bottom-right seat */}
        <div
          className={cn(
            'absolute bottom-0 right-1 whitespace-nowrap rounded-full px-3 py-1 text-xs transition-all duration-300',
            currentTurn.seatIndex === 2 && !transitioning
              ? 'border-[1.5px] border-teal bg-surface font-semibold text-teal-deep'
              : 'border border-line bg-paper font-medium text-ink-muted',
          )}
        >
          {TURNS[2]!.speaker}
        </div>
      </div>

      <p className="mt-3 text-center text-xs leading-relaxed text-ink-muted">
        {paused
          ? 'Live preview paused (reduced motion / low-data active). No scores shown while you speak.'
          : 'The speaker’s ring drains calmly as the timer runs. No scores are shown while you speak.'}
      </p>
    </div>
  );
}

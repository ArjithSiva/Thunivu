import { useAutoAnimate } from '@formkit/auto-animate/react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  assignRolesForRound,
  ROLE_CARDS,
  SEEDED_PROMPTS,
  SEEDED_SUBJECTS,
  type CircleRole,
} from '@thunivu/shared';
import { RoleCardDrawer } from '../components/RoleCardDrawer.js';
import { ScaffolderDrawer } from '../components/ScaffolderDrawer.js';
import { StudyCircleRing } from '../components/StudyCircleRing.js';
import { Button } from '../components/ui/Button.js';

interface TranscriptLine {
  id: string;
  speaker: string;
  role: string;
  text: string;
  isMalar?: boolean;
}

const PARTICIPANTS = [
  { id: 'you', label: 'You' },
  { id: 'bridge-wave', label: 'BridgeWave' },
  { id: 'ohm-spark', label: 'OhmSpark' },
] as const;

const BOT_LINES: Record<Exclude<CircleRole, 'participant'>, Record<string, string>> = {
  explainer: {
    'bridge-wave':
      'The main idea is how this principle links cause and effect. In a simple lab setup, we can measure it step by step and see the change clearly.',
    'ohm-spark':
      'First, we look at the boundary condition. For example, when the load or input changes, the system behaves safely only within its design limit.',
  },
  questioner: {
    'bridge-wave':
      'Can you explain why this happens when we double one of the inputs in a real circuit or setup?',
    'ohm-spark':
      'What happens if a student forgets that safety limit during a lab experiment?',
  },
  summarizer: {
    'bridge-wave':
      'In summary, we covered the core definition, one practical engineering example, and what to watch out for in the lab.',
    'ohm-spark':
      'The key point to remember is connecting the formula to real behavior using clear, short sentences.',
  },
};

function getRoleCard(role: CircleRole) {
  return (
    ROLE_CARDS.find((card) => card.role === role) ?? ROLE_CARDS[0]!
  );
}

export function DemoPage() {
  const [searchParams] = useSearchParams();
  const initialSubject = searchParams.get('subject') ?? 'EE3251';
  const [subjectCode, setSubjectCode] = useState(
    SEEDED_SUBJECTS.some((s) => s.code === initialSubject) ? initialSubject : 'EE3251',
  );

  const [stage, setStage] = useState<'intro' | 'active' | 'done'>('intro');
  const [roundIndex, setRoundIndex] = useState(0); // 0, 1, 2
  const [turnIndex, setTurnIndex] = useState(0); // 0: explainer, 1: questioner, 2: summarizer
  const [draft, setDraft] = useState('');
  const [transcript, setTranscript] = useState<TranscriptLine[]>([]);
  const [secondsRemaining, setSecondsRemaining] = useState(90);
  const [completedUserTurns, setCompletedUserTurns] = useState(0);
  const [transcriptRef] = useAutoAnimate<HTMLUListElement>();

  const subjectPrompts = useMemo(
    () => SEEDED_PROMPTS.filter((p) => p.subjectCode === subjectCode),
    [subjectCode],
  );
  const currentPrompt = subjectPrompts[roundIndex % subjectPrompts.length] ?? SEEDED_PROMPTS[0]!;
  const currentSubject =
    SEEDED_SUBJECTS.find((s) => s.code === subjectCode) ?? SEEDED_SUBJECTS[0]!;

  const assignments = useMemo(
    () => assignRolesForRound(PARTICIPANTS.map((p) => p.id), roundIndex),
    [roundIndex],
  );

  const turnOrder: Exclude<CircleRole, 'participant'>[] = ['explainer', 'questioner', 'summarizer'];
  const activeRole = turnOrder[turnIndex] ?? 'explainer';
  const activeAssignment = assignments.find((a) => a.role === activeRole) ?? assignments[0]!;
  const activeParticipant =
    PARTICIPANTS.find((p) => p.id === activeAssignment.participantId) ?? PARTICIPANTS[0]!;
  const yourAssignment = assignments.find((a) => a.participantId === 'you')!;
  const yourRoleCard = getRoleCard(yourAssignment.role);
  const activeRoleCard = getRoleCard(activeRole);
  const isYourTurn = activeParticipant.id === 'you';

  // Timer countdown during active turns (no scores shown during turn)
  useEffect(() => {
    if (stage !== 'active') return;
    const id = window.setInterval(() => {
      setSecondsRemaining((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [stage, roundIndex, turnIndex]);

  function startDemo() {
    setRoundIndex(0);
    setTurnIndex(0);
    setCompletedUserTurns(0);
    setSecondsRemaining(ROLE_CARDS[0]!.defaultDurationSeconds);
    setTranscript([
      {
        id: 'malar-welcome',
        speaker: 'Malar (Moderator)',
        role: 'guide',
        isMalar: true,
        text: `Welcome! This is a 3-round demo circle on ${currentSubject.name}. Everyone will explain once. Take your time — no scores are shown during turns.`,
      },
    ]);
    setStage('active');
  }

  function advanceTurn(customLine?: string) {
    const lineText =
      customLine?.trim() ||
      (activeParticipant.id === 'you'
        ? '(Turn completed without text note.)'
        : (BOT_LINES[activeRole][activeParticipant.id] ?? 'Thanks for sharing that clear point!'));

    setTranscript((prev) => [
      ...prev,
      {
        id: `${roundIndex}-${turnIndex}-${Date.now()}`,
        speaker: activeParticipant.label,
        role: activeRoleCard.title,
        text: lineText,
      },
    ]);

    if (activeParticipant.id === 'you') {
      setCompletedUserTurns((c) => c + 1);
    }
    setDraft('');

    if (turnIndex < 2) {
      const nextTurn = turnIndex + 1;
      setTurnIndex(nextTurn);
      setSecondsRemaining(getRoleCard(turnOrder[nextTurn]!).defaultDurationSeconds);
    } else if (roundIndex < 2) {
      const nextRound = roundIndex + 1;
      setRoundIndex(nextRound);
      setTurnIndex(0);
      setSecondsRemaining(ROLE_CARDS[0]!.defaultDurationSeconds);
      setTranscript((prev) => [
        ...prev,
        {
          id: `malar-round-${nextRound}`,
          speaker: 'Malar (Moderator)',
          role: 'guide',
          isMalar: true,
          text: `Great work! Roles are rotating for Round ${nextRound + 1} of 3.`,
        },
      ]);
    } else {
      setStage('done');
    }
  }

  function handleUserSubmit(event: FormEvent) {
    event.preventDefault();
    if (!isYourTurn) return;
    advanceTurn(draft);
  }

  if (stage === 'intro') {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-6 px-4 py-8 sm:px-6 sm:py-12">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex min-h-7 items-center rounded-full bg-amber px-3 text-xs font-semibold text-on-amber">
            Demo mode · No login required
          </span>
          <span className="text-xs text-ink-muted">1 human + 2 bot peers</span>
        </div>

        <div>
          <h1 className="text-3xl font-bold text-teal-deep">Try a Speaking Circle</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            Malar will guide you through 3 quick rounds alongside <strong>BridgeWave</strong> and{' '}
            <strong>OhmSpark</strong>. You’ll rotate through Explainer, Questioner, and Summarizer.
          </p>
        </div>

        <div className="space-y-3 rounded-2xl border border-line bg-surface p-5">
          <p className="text-xs font-semibold text-ink">Pick a demo subject</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {SEEDED_SUBJECTS.map((sub) => (
              <button
                key={sub.code}
                type="button"
                onClick={() => setSubjectCode(sub.code)}
                className={
                  subjectCode === sub.code
                    ? 'min-h-11 rounded-xl border border-teal bg-teal px-3 py-2 text-left text-xs font-semibold text-on-teal'
                    : 'min-h-11 rounded-xl border border-line bg-paper px-3 py-2 text-left text-xs font-semibold text-ink hover:border-teal'
                }
              >
                <span className="block">{sub.code}</span>
                <span className="opacity-85">{sub.shortName}</span>
              </button>
            ))}
          </div>
          <p className="text-xs text-ink-muted">
            Seeded placeholder content — pending faculty review.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button onClick={startDemo}>Start 3-round demo</Button>
          <Link
            to="/dashboard"
            className="inline-flex min-h-11 items-center rounded-full border border-line-strong bg-surface px-5 text-sm font-semibold text-ink hover:border-teal"
          >
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }

  if (stage === 'done') {
    const demoScoreClarity = Math.min(5, Math.max(3, completedUserTurns + 2));
    const demoScoreStructure = Math.min(5, Math.max(3, completedUserTurns + 1));
    return (
      <div className="mx-auto w-full max-w-2xl space-y-6 px-4 py-8 sm:px-6 sm:py-12">
        <span className="inline-flex min-h-7 items-center rounded-full bg-amber px-3 text-xs font-semibold text-on-amber">
          Demo mode · Demo response
        </span>
        <h1 className="text-3xl font-bold text-teal-deep">Nice work completing all 3 rounds!</h1>
        <p className="text-sm leading-relaxed text-ink-muted">
          You completed <strong>{completedUserTurns}</strong> speaking turns across Explainer,
          Questioner, and Summarizer in a 3-person circle facilitated by Malar.
        </p>

        {/* Demo Scorecard Preview */}
        <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-teal-deep">
              Your private Clarity & Structure preview
            </h2>
            <span className="text-xs font-medium text-ink-muted">Sample demo calculation</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-line bg-paper p-3.5">
              <p className="text-xs text-ink-muted">Clarity</p>
              <p className="mt-1 text-2xl font-bold text-teal-deep">{demoScoreClarity} / 5</p>
            </div>
            <div className="rounded-xl border border-line bg-paper p-3.5">
              <p className="text-xs text-ink-muted">Structure</p>
              <p className="mt-1 text-2xl font-bold text-teal-deep">{demoScoreStructure} / 5</p>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-ink-muted">
            In live circles, scores are calculated from your own English turns only and paired with
            2–3 calm tips plus a private “Say it again” retry.
          </p>
        </section>

        {/* Demo Anonymous Badge Round Preview */}
        <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
          <h2 className="text-base font-bold text-teal-deep">
            Anonymous Peer-Appreciation Badge preview
          </h2>
          <p className="text-xs text-ink-muted">
            At the end of every live circle, peers appreciate each other with positive-only badges —
            revealed together without ever showing who gave which badge.
          </p>
          <div className="flex flex-wrap gap-2">
            <span className="inline-flex min-h-9 items-center rounded-full bg-amber px-3.5 text-xs font-semibold text-on-amber">
              Clear Explainer
            </span>
            <span className="inline-flex min-h-9 items-center rounded-full border border-line bg-paper px-3.5 text-xs font-semibold text-ink">
              Brave Attempt
            </span>
            <span className="inline-flex min-h-9 items-center rounded-full border border-line bg-paper px-3.5 text-xs font-semibold text-ink">
              Great Questioner
            </span>
          </div>
        </section>

        <div className="flex flex-wrap gap-3">
          <Button onClick={startDemo}>Run demo again</Button>
          <Link
            to="/register"
            className="inline-flex min-h-11 items-center rounded-full bg-teal px-5 text-sm font-semibold text-on-teal hover:bg-teal-deep"
          >
            Create student account
          </Link>
          <Link
            to="/dashboard"
            className="inline-flex min-h-11 items-center rounded-full border border-line-strong bg-surface px-5 text-sm font-semibold text-ink hover:border-teal"
          >
            Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex min-h-7 items-center rounded-full bg-amber px-2.5 text-xs font-semibold text-on-amber">
            Demo mode
          </span>
          <span className="text-xs font-semibold text-teal-deep">
            Round {roundIndex + 1} / 3 · {currentSubject.code}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <ScaffolderDrawer
            demoOnly
            subjectCode={currentSubject.code}
            topicTitle={currentSubject.name}
            onInsertStarter={isYourTurn ? (text) => setDraft((d) => `${d}${text}`) : undefined}
          />
          <RoleCardDrawer
            roleCard={yourRoleCard}
            onInsertStarter={isYourTurn ? (text) => setDraft((d) => `${d}${text}`) : undefined}
            triggerLabel={`Your role: ${yourRoleCard.title}`}
          />
        </div>
      </div>

      {/* Prompt banner */}
      <div className="rounded-2xl border border-line bg-surface p-4">
        <p className="text-xs font-semibold text-teal">
          Level {currentPrompt.level} · {currentPrompt.levelLabel}
        </p>
        <p className="mt-1 text-sm font-semibold leading-relaxed text-ink">
          {currentPrompt.promptText}
        </p>
      </div>

      {/* Signature Study Circle Ring */}
      <StudyCircleRing
        topic={currentSubject.shortName}
        roundLabel={`Round ${roundIndex + 1} / 3`}
        secondsRemaining={secondsRemaining}
        totalSeconds={activeRoleCard.defaultDurationSeconds}
        speakerRoleLabel={`${activeParticipant.label} · ${activeRoleCard.title}`}
        seatLabelYou={`You · ${yourRoleCard.title}`}
        seatLabelLeft={`BridgeWave · ${getRoleCard(assignments.find((a) => a.participantId === 'bridge-wave')!.role).title}`}
        seatLabelRight={`OhmSpark · ${getRoleCard(assignments.find((a) => a.participantId === 'ohm-spark')!.role).title}`}
      />

      {/* Turn action panel */}
      {isYourTurn ? (
        <form
          onSubmit={handleUserSubmit}
          className="space-y-3 rounded-2xl border border-teal bg-surface p-4"
        >
          <p className="text-xs font-semibold text-teal-deep">
            Your turn as {activeRoleCard.title} — type your response (no mic needed in demo)
          </p>
          <textarea
            rows={3}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={activeRoleCard.starters[0] ?? 'Share your idea in short sentences…'}
            className="w-full rounded-lg border border-line-strong bg-paper p-3 text-sm text-ink placeholder:text-ink-muted focus:border-teal"
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit">Finish turn</Button>
            <Button
              variant="outline"
              onClick={() => setDraft((d) => `${d}${activeRoleCard.starters[0]?.replace(/…$/, ' ') ?? ''}`)}
            >
              Insert starter
            </Button>
            <Button variant="ghost" onClick={() => setStage('done')} className="text-brick">
              Leave demo
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold text-ink">
              {activeParticipant.label} is speaking ({activeRoleCard.title})
            </p>
            <p className="mt-0.5 text-xs text-ink-muted">
              Click below to play their scripted demo turn and continue.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button onClick={() => advanceTurn()}>Play bot turn</Button>
            <Button variant="ghost" onClick={() => setStage('done')} className="text-brick">
              Leave
            </Button>
          </div>
        </div>
      )}

      {/* Live transcript */}
      <section className="rounded-2xl border border-line bg-surface p-4">
        <p className="mb-2 text-xs font-semibold text-ink-muted">Live transcript (no scores during turn)</p>
        <ul ref={transcriptRef} className="space-y-2.5">
          {transcript.map((line) => (
            <li
              key={line.id}
              className={
                line.isMalar
                  ? 'rounded-xl border border-amber/50 bg-amber-soft px-3 py-2 text-xs text-ink'
                  : 'rounded-xl border border-line bg-paper px-3 py-2 text-xs text-ink'
              }
            >
              <span className="font-semibold text-teal-deep">
                {line.speaker}
                {!line.isMalar && ` · ${line.role}`}:{' '}
              </span>
              <span>{line.text}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

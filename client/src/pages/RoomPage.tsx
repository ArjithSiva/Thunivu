import { useAutoAnimate } from '@formkit/auto-animate/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import type { Socket } from 'socket.io-client';
import {
  BADGE_CATALOGUE,
  LiveKitTokenResponseSchema,
  ROLE_CARDS,
  SOCKET_EVENTS,
  type BadgeRoundStartPayload,
  type BadgesRevealPayload,
  type LiveKitTokenResponse,
  type MinutesStatePayload,
  type PeerLeftPayload,
  type RoomSnapshot,
  type TimerSyncPayload,
  type TranscriptEntry,
} from '@thunivu/shared';
import { LeaveReportDrawer } from '../components/LeaveReportDrawer.js';
import { MinutesBoxBar } from '../components/MinutesBoxBar.js';
import { RoleCardDrawer } from '../components/RoleCardDrawer.js';
import { ScaffolderDrawer } from '../components/ScaffolderDrawer.js';
import { StudyCircleRing } from '../components/StudyCircleRing.js';
import { Button } from '../components/ui/Button.js';
import { apiRequest } from '../lib/api.js';
import { createThunivuSocket } from '../lib/socket.js';
import { mergeTranscriptEntry } from '../lib/speech.js';

export function RoomPage() {
  const { roomId = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const navState = (location.state as { textOnly?: boolean; muteChimes?: boolean } | null) ?? {};

  const socketRef = useRef<Socket | null>(null);
  const clockOffsetRef = useRef(0);
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [timerEndsAt, setTimerEndsAt] = useState<number | null>(null);
  const [durationSeconds, setDurationSeconds] = useState(90);
  const [secondsRemaining, setSecondsRemaining] = useState(90);
  const [connected, setConnected] = useState(true);
  const [textOnlyMode, setTextOnlyMode] = useState(Boolean(navState.textOnly));
  const [peerNotice, setPeerNotice] = useState<string | null>(null);
  const [audioInfo, setAudioInfo] = useState<LiveKitTokenResponse | null>(null);
  const [badgeRound, setBadgeRound] = useState<BadgeRoundStartPayload | null>(null);
  const [selectedBadges, setSelectedBadges] = useState<Record<string, string>>({});
  const [badgesSubmitted, setBadgesSubmitted] = useState(false);
  const [badgesRevealed, setBadgesRevealed] = useState<BadgesRevealPayload | null>(null);
  const [minutesState, setMinutesState] = useState<MinutesStatePayload | null>(null);
  const [draft, setDraft] = useState('');
  const [interimCaption, setInterimCaption] = useState('');
  const [transcriptRef] = useAutoAnimate<HTMLUListElement>();

  useEffect(() => {
    if (!roomId) return;
    const socket = createThunivuSocket();
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('ROOM_ATTACH', { roomId });
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on(SOCKET_EVENTS.ROOM_JOINED, (next: RoomSnapshot) => {
      setSnapshot(next);
      if (next.timer) {
        clockOffsetRef.current = next.timer.serverNow - Date.now();
        setTimerEndsAt(next.timer.endsAt);
        setDurationSeconds(next.timer.durationSeconds);
      }
    });

    socket.on(SOCKET_EVENTS.TIMER_SYNC, (timer: TimerSyncPayload) => {
      clockOffsetRef.current = timer.serverNow - Date.now();
      setTimerEndsAt(timer.endsAt);
      setDurationSeconds(timer.durationSeconds);
    });

    socket.on(
      SOCKET_EVENTS.TRANSCRIPT_UPDATE,
      (payload: { roomId: string; entry: TranscriptEntry }) => {
        setSnapshot((prev) =>
          prev
            ? { ...prev, transcript: mergeTranscriptEntry(prev.transcript, payload.entry) }
            : prev,
        );
      },
    );

    socket.on(SOCKET_EVENTS.PEER_LEFT, (payload: PeerLeftPayload) => {
      setPeerNotice(payload.message);
    });

    socket.on(SOCKET_EVENTS.BADGE_ROUND_START, (payload: BadgeRoundStartPayload) => {
      setBadgeRound(payload);
    });

    socket.on(SOCKET_EVENTS.BADGES_REVEAL, (payload: BadgesRevealPayload) => {
      setBadgesRevealed(payload);
    });

    socket.on(SOCKET_EVENTS.MINUTES_STATE, (payload: MinutesStatePayload) => {
      setMinutesState(payload);
    });

    socket.connect();

    if (!navState.textOnly) {
      apiRequest<unknown>(`/api/rooms/${roomId}/livekit-token`, { method: 'POST' })
        .then((raw) => setAudioInfo(LiveKitTokenResponseSchema.parse(raw)))
        .catch(() => setAudioInfo(null));
    }

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [roomId, navState.textOnly]);

  // Compute remaining seconds from authoritative server endsAt + clock offset
  useEffect(() => {
    if (!timerEndsAt) return;
    const update = () => {
      const serverNow = Date.now() + clockOffsetRef.current;
      setSecondsRemaining(Math.max(0, Math.ceil((timerEndsAt - serverNow) / 1000)));
    };
    update();
    const id = window.setInterval(update, 500);
    return () => window.clearInterval(id);
  }, [timerEndsAt]);

  // Feature-detected live interim captions via browser SpeechRecognition (silent no-op if unsupported)
  useEffect(() => {
    if (!snapshot || textOnlyMode || snapshot.activeSpeakerPeerId !== snapshot.yourSessionPeerId) {
      setInterimCaption('');
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const Rec = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!Rec) return;

    try {
      const rec = new Rec();
      rec.lang = 'en-IN';
      rec.interimResults = true;
      rec.continuous = true;
      rec.onresult = (ev) => {
        let text = '';
        for (let i = 0; i < ev.results.length; i += 1) {
          text += ev.results[i]?.[0]?.transcript ?? '';
        }
        setInterimCaption(text.trim());
      };
      rec.onerror = () => setInterimCaption('');
      rec.start();
      return () => {
        try {
          rec.stop();
        } catch {
          // ignore stop race
        }
      };
    } catch {
      return;
    }
  }, [snapshot, textOnlyMode]);

  function handleSendTurn(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim()) return;
    socketRef.current?.emit(SOCKET_EVENTS.TRANSCRIPT_UPDATE, {
      roomId,
      text: draft.trim(),
    });
    setDraft('');
  }

  function handleFinishTurn() {
    socketRef.current?.emit(SOCKET_EVENTS.TURN_END, {
      roomId,
      text: draft.trim() || undefined,
    });
    setDraft('');
  }

  function handleLeaveRoom() {
    socketRef.current?.emit('ROOM_LEAVE_PERMANENT', { roomId });
    navigate('/dashboard');
  }

  if (!snapshot) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 text-center text-sm text-ink-muted" role="status">
        Connecting to your speaking circle…
      </div>
    );
  }

  function handleSubmitBadges() {
    const awards = Object.entries(selectedBadges)
      .filter(([, badgeTypeId]) => Boolean(badgeTypeId))
      .map(([recipientSessionPeerId, badgeTypeId]) => ({
        recipientSessionPeerId,
        badgeTypeId,
      }));
    socketRef.current?.emit(SOCKET_EVENTS.BADGE_SUBMIT, { roomId, awards });
    setBadgesSubmitted(true);
  }

  if (snapshot.status === 'ended') {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-5 px-4 py-8 sm:py-12">
        <span className="inline-flex min-h-7 items-center rounded-full bg-amber px-3 text-xs font-semibold text-on-amber">
          {badgesRevealed ? 'Badges revealed' : badgeRound ? 'Peer-Appreciation Badge Round' : 'Session ended'}
        </span>
        <h1 className="text-2xl font-bold text-teal-deep sm:text-3xl">
          {snapshot.endReason === 'only_one_remaining'
            ? 'Circle ended early — only one participant remained'
            : 'Great work finishing this speaking circle!'}
        </h1>

        {badgeRound && !badgesRevealed && (
          <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
            <p className="text-xs text-ink-muted">{badgeRound.note}</p>
            {badgesSubmitted ? (
              <p className="rounded-xl border border-teal/40 bg-paper p-3 text-xs font-medium text-teal-deep">
                Submitted! Waiting for others (or the timer) so all badges reveal together.
              </p>
            ) : (
              <>
                <div className="space-y-3">
                  {badgeRound.peers.map((peer) => (
                    <div key={peer.sessionPeerId} className="space-y-2 rounded-xl border border-line bg-paper p-3.5">
                      <p className="text-xs font-bold text-teal-deep">
                        {peer.displayName} · {peer.role}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {BADGE_CATALOGUE.filter((b) =>
                          peer.suggestedBadgeIds.includes(b.id),
                        ).map((badge) => {
                          const active = selectedBadges[peer.sessionPeerId] === badge.id;
                          return (
                            <button
                              key={badge.id}
                              type="button"
                              onClick={() =>
                                setSelectedBadges((prev) => ({
                                  ...prev,
                                  [peer.sessionPeerId]: active ? '' : badge.id,
                                }))
                              }
                              className={
                                active
                                  ? 'min-h-9 rounded-full bg-amber px-3 text-xs font-semibold text-on-amber'
                                  : 'min-h-9 rounded-full border border-line-strong bg-surface px-3 text-xs font-medium text-ink hover:border-teal'
                              }
                            >
                              {badge.label_en}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button onClick={handleSubmitBadges}>Send badges</Button>
                  <Button variant="ghost" onClick={handleSubmitBadges}>
                    Skip for now
                  </Button>
                </div>
              </>
            )}
          </section>
        )}

        {badgesRevealed && (
          <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
            <h2 className="text-base font-bold text-teal-deep">Your anonymous badges</h2>
            {badgesRevealed.badges.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {badgesRevealed.badges.map((b, i) => (
                  <span
                    key={`${b.badgeTypeId}-${i}`}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-amber px-3.5 text-xs font-semibold text-on-amber"
                  >
                    {b.label_en} · <span lang="ta" style={{ fontFamily: 'var(--font-tamil)' }}>{b.label_ta}</span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-sm text-ink-muted">{badgesRevealed.note}</p>
            )}
          </section>
        )}

        <div className="flex flex-wrap gap-3">
          <Link
            to={`/feedback/${roomId}`}
            className="inline-flex min-h-11 items-center rounded-full bg-teal px-5 text-sm font-semibold text-on-teal"
          >
            View my feedback & scorecard
          </Link>
          <Link
            to="/history"
            className="inline-flex min-h-11 items-center rounded-full border border-teal px-5 text-sm font-semibold text-teal-deep"
          >
            History & Badge Wall
          </Link>
        </div>
      </div>
    );
  }

  const me = snapshot.participants.find((p) => p.sessionPeerId === snapshot.yourSessionPeerId);
  const peers = snapshot.participants.filter((p) => p.sessionPeerId !== snapshot.yourSessionPeerId);
  const myRoleCard =
    ROLE_CARDS.find((c) => c.role === me?.role) ?? ROLE_CARDS[0]!;
  const isMyTurn = snapshot.activeSpeakerPeerId === snapshot.yourSessionPeerId;
  const qualityBars = !connected ? 1 : audioInfo?.mode === 'mock' ? 2 : 3;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 px-4 py-6 sm:px-6">
      {!connected && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber/60 bg-amber-soft px-3.5 py-2.5 text-xs font-medium text-ink"
          role="status"
        >
          <span>Reconnect in progress… holding your seat.</span>
          {!textOnlyMode && (
            <button
              type="button"
              onClick={() => setTextOnlyMode(true)}
              className="inline-flex min-h-8 items-center rounded-full border border-ink/20 bg-surface px-3 text-xs font-semibold text-ink"
            >
              Switch to text-only to save connection
            </button>
          )}
        </div>
      )}

      {interimCaption && isMyTurn && (
        <div className="rounded-xl border border-teal/30 bg-paper px-3.5 py-2 text-xs text-ink">
          <span className="font-semibold text-teal">Live caption:</span> {interimCaption}
        </div>
      )}

      {peerNotice && (
        <div className="rounded-xl border border-line bg-surface px-3.5 py-2 text-xs text-ink">
          {peerNotice}
        </div>
      )}

      {audioInfo?.mode === 'mock' && (
        <div className="rounded-xl border border-amber/60 bg-amber-soft px-3.5 py-2 text-xs text-ink">
          <strong className="font-semibold">Demo response:</strong> {audioInfo.message}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold text-teal-deep">
            {snapshot.subjectCode} · Round {Math.max(1, snapshot.currentRound)} / {snapshot.totalRounds}
          </span>
          <span
            title={`Connection quality: ${qualityBars}/3`}
            aria-label={`Connection quality ${qualityBars} out of 3 bars`}
            className="inline-flex items-end gap-0.5 px-1"
          >
            <span className={`h-2 w-1 rounded-xs ${qualityBars >= 1 ? 'bg-teal' : 'bg-line-strong'}`} />
            <span className={`h-3 w-1 rounded-xs ${qualityBars >= 2 ? 'bg-teal' : 'bg-line-strong'}`} />
            <span className={`h-4 w-1 rounded-xs ${qualityBars >= 3 ? 'bg-teal' : 'bg-line-strong'}`} />
          </span>
          {snapshot.joinCode && (
            <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 font-mono text-xs">
              Code: {snapshot.joinCode}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <ScaffolderDrawer
            subjectCode={snapshot.subjectCode}
            topicTitle={snapshot.promptText ?? undefined}
            onInsertStarter={(s) => setDraft((d) => `${d}${s}`)}
          />
          <RoleCardDrawer
            roleCard={myRoleCard}
            onInsertStarter={isMyTurn ? (s) => setDraft((d) => `${d}${s}`) : undefined}
            triggerLabel={`Role: ${myRoleCard.title}`}
          />
          <LeaveReportDrawer roomId={roomId} peers={peers} onLeave={handleLeaveRoom} />
        </div>
      </div>

      {snapshot.promptText && (
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-sm font-semibold leading-relaxed text-ink">{snapshot.promptText}</p>
        </div>
      )}

      <MinutesBoxBar
        roomId={roomId}
        yourSessionPeerId={snapshot.yourSessionPeerId}
        socketRef={socketRef}
        minutesState={minutesState}
        textOnlyMode={textOnlyMode}
      />

      <StudyCircleRing
        topic={snapshot.subjectCode}
        roundLabel={`Round ${Math.max(1, snapshot.currentRound)} / ${snapshot.totalRounds}`}
        secondsRemaining={secondsRemaining}
        totalSeconds={durationSeconds}
        speakerRoleLabel={snapshot.activeTurnRole ? `${snapshot.activeTurnRole} turn` : 'Waiting'}
        seatLabelYou={`You · ${me?.displayName ?? 'You'}`}
        seatLabelLeft={peers[0]?.displayName ?? 'Waiting…'}
        seatLabelRight={peers[1]?.displayName ?? (snapshot.malarIsSummarizer ? 'Malar (Summarizer)' : 'Waiting…')}
      />

      {snapshot.status === 'waiting' && snapshot.mode === 'private' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-muted">
            Waiting for at least 2 participants ({snapshot.participants.length} / 4 joined).
          </p>
          <Button
            onClick={() => socketRef.current?.emit('PRIVATE_ROOM_START', { roomId })}
            disabled={snapshot.participants.length < 2}
          >
            Start circle
          </Button>
        </div>
      )}

      {snapshot.status === 'active' && (
        <form onSubmit={handleSendTurn} className="space-y-2.5 rounded-2xl border border-line bg-surface p-4">
          <textarea
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              isMyTurn
                ? 'Type your contribution or speak into your mic…'
                : 'Share a helpful note or wait for your turn…'
            }
            className="w-full rounded-lg border border-line-strong bg-paper p-3 text-sm text-ink"
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="outline">
              Send text
            </Button>
            {isMyTurn && <Button onClick={handleFinishTurn}>Finish my turn</Button>}
          </div>
        </form>
      )}

      <section className="rounded-2xl border border-line bg-surface p-4">
        <p className="mb-2 text-xs font-semibold text-ink-muted">Live transcript</p>
        <ul ref={transcriptRef} className="space-y-2">
          {snapshot.transcript.map((line) => (
            <li
              key={line.id}
              className={
                line.isBot
                  ? 'rounded-xl border border-amber/50 bg-amber-soft px-3 py-2 text-xs text-ink'
                  : 'rounded-xl border border-line bg-paper px-3 py-2 text-xs text-ink'
              }
            >
              <span className="font-semibold text-teal-deep">
                {line.speakerName} · {line.role}:{' '}
              </span>
              {line.text}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

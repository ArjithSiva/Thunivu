import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Copy, QrCode as QrCodeIcon } from 'lucide-react';
import type { Socket } from 'socket.io-client';
import {
  PartnersListResponseSchema,
  SEEDED_SUBJECTS,
  SOCKET_EVENTS,
  type PracticePartnerPublic,
  type PromptLevel,
  type QueueStatusPayload,
  type Regulation,
} from '@thunivu/shared';
import { MicCheckCard } from '../components/MicCheckCard.js';
import { QrCode } from '../components/QrCode.js';
import { AvatarGlyph } from '../components/ui/AvatarGlyph.js';
import { Button } from '../components/ui/Button.js';
import { Input } from '../components/ui/Input.js';
import { Select } from '../components/ui/Select.js';
import { apiRequest, ApiRequestError } from '../lib/api.js';
import { useAuth } from '../lib/auth.js';
import { useLowData } from '../lib/lowData.js';
import { createThunivuSocket } from '../lib/socket.js';

export function MatchPage() {
  const { user, loading } = useAuth();
  const { lowData } = useLowData();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const socketRef = useRef<Socket | null>(null);

  const initialSubject = searchParams.get('subject') ?? 'EE3251';
  const initialReg =
    SEEDED_SUBJECTS.find((s) => s.code === initialSubject)?.regulationCode ?? 'R2021';
  const [regulation, setRegulation] = useState<Regulation>(initialReg);
  const regulationSubjects = SEEDED_SUBJECTS.filter((s) => s.regulationCode === regulation);
  const [subjectCode, setSubjectCode] = useState(
    SEEDED_SUBJECTS.some((s) => s.code === initialSubject) ? initialSubject : 'EE3251',
  );
  const [level, setLevel] = useState<PromptLevel>(1);
  const [textOnly, setTextOnly] = useState(lowData);
  const [muteChimes, setMuteChimes] = useState(lowData);

  const [queueStatus, setQueueStatus] = useState<QueueStatusPayload | null>(null);
  const [privateRoom, setPrivateRoom] = useState<{ roomId: string; joinCode: string } | null>(null);
  const [joinCodeInput, setJoinCodeInput] = useState(
    (searchParams.get('code') ?? '').toUpperCase().slice(0, 6),
  );
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [partners, setPartners] = useState<PracticePartnerPublic[]>([]);
  const [partnerPseudoInput, setPartnerPseudoInput] = useState('');
  const [partnerNotice, setPartnerNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    apiRequest<unknown>('/api/partners')
      .then((raw) => setPartners(PartnersListResponseSchema.parse(raw).partners))
      .catch(() => {
        // non-fatal
      });
  }, [user]);

  const currentSubject =
    regulationSubjects.find((s) => s.code === subjectCode) ??
    regulationSubjects[0] ??
    SEEDED_SUBJECTS[0]!;
  const currentUnitId = currentSubject.units[0]?.id ?? 'ee3251-u1';

  useEffect(() => {
    const filtered = SEEDED_SUBJECTS.filter((s) => s.regulationCode === regulation);
    if (!filtered.some((s) => s.code === subjectCode) && filtered[0]) {
      setSubjectCode(filtered[0].code);
    }
  }, [regulation, subjectCode]);

  useEffect(() => {
    return () => {
      socketRef.current?.disconnect();
      socketRef.current = null;
    };
  }, []);

  function ensureSocket(): Socket {
    if (socketRef.current) return socketRef.current;
    const socket = createThunivuSocket();
    socket.on(SOCKET_EVENTS.QUEUE_STATUS, (payload: QueueStatusPayload) => {
      setQueueStatus(payload);
      if (payload.status === 'matched' && payload.roomId) {
        navigate(`/room/${payload.roomId}`, { state: { textOnly, muteChimes } });
      }
      if (payload.status === 'error' && payload.message) {
        setError(payload.message);
      }
    });
    socketRef.current = socket;
    return socket;
  }

  function joinPublicQueue() {
    setError(null);
    const socket = ensureSocket();
    if (!socket.connected) socket.connect();
    socket.emit(SOCKET_EVENTS.QUEUE_JOIN, {
      subjectCode,
      unitId: currentUnitId,
      level,
      schoolMedium: 'any',
      textOnly,
      useRealName: user?.profile.displayMode === 'real_name',
    });
  }

  function cancelQueue() {
    socketRef.current?.emit('QUEUE_LEAVE');
    setQueueStatus(null);
  }

  function acceptTwoPerson() {
    socketRef.current?.emit('QUEUE_ACCEPT_TWO_PERSON');
  }

  async function createPrivateCircle() {
    setError(null);
    try {
      const created = await apiRequest<{ roomId: string; joinCode: string }>('/api/rooms/private', {
        method: 'POST',
        body: {
          subjectCode,
          unitId: currentUnitId,
          level,
          textOnly,
          useRealName: user?.profile.displayMode === 'real_name',
        },
      });
      setPrivateRoom(created);
      const socket = ensureSocket();
      if (!socket.connected) socket.connect();
      socket.emit('ROOM_ATTACH', { roomId: created.roomId });
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to create private circle.');
    }
  }

  async function joinPrivateCircle(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const joined = await apiRequest<{ roomId: string }>('/api/rooms/private/join', {
        method: 'POST',
        body: {
          joinCode: joinCodeInput.trim().toUpperCase(),
          textOnly,
          useRealName: user?.profile.displayMode === 'real_name',
        },
      });
      navigate(`/room/${joined.roomId}`, { state: { textOnly, muteChimes } });
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to join private circle.');
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 text-sm text-ink-muted" role="status">
        Loading matching room…
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-2xl border border-line bg-surface p-6 text-center">
          <h1 className="text-xl font-bold text-teal-deep">Sign in to join peer circles</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Live matching requires an account with 18+ confirmation and consents. Or try Demo Mode
            without signing in.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link
              to="/login"
              className="inline-flex min-h-11 items-center rounded-full bg-teal px-5 text-xs font-semibold text-on-teal"
            >
              Sign in
            </Link>
            <Link
              to="/demo"
              className="inline-flex min-h-11 items-center rounded-full border border-teal px-5 text-xs font-semibold text-teal-deep"
            >
              Try demo
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div>
        <h1 className="text-2xl font-bold text-teal-deep sm:text-3xl">Join a Speaking Circle</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Check your microphone or join text-only, then match with 3–4 peers or share a private code.
        </p>
      </div>

      {!user.canJoinPeerRooms && (
        <div className="rounded-2xl border border-brick/40 bg-surface p-4 text-sm" role="alert">
          <p className="font-semibold text-brick">18+ confirmation required for live peer rooms</p>
          <p className="mt-1 text-xs text-ink-muted">
            Please practice in solo Demo Mode or{' '}
            <Link to={`/viva?subject=${subjectCode}`} className="font-semibold text-teal-deep underline">
              the AI Viva Simulator with Dr. Arivu
            </Link>
            .
          </p>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-brick/50 bg-surface px-4 py-3 text-xs font-medium text-brick" role="alert">
          {error}
        </div>
      )}

      <MicCheckCard
        textOnly={textOnly}
        onTextOnlyChange={setTextOnly}
        muteChimes={muteChimes}
        onMuteChimesChange={setMuteChimes}
      />

      {/* Regulation + Subject + level */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-line bg-surface p-5 sm:grid-cols-3">
        <Select
          id="match-regulation"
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
          id="match-subject"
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
          id="match-level"
          label="Difficulty"
          value={String(level)}
          onValueChange={(v) => setLevel(Number(v) as PromptLevel)}
          options={[
            { value: '1', label: 'Level 1 · Define & example' },
            { value: '2', label: 'Level 2 · Compare & contrast' },
            { value: '3', label: 'Level 3 · Apply to a mini problem' },
          ]}
          triggerClassName="bg-paper"
        />
      </div>

      {/* Public queue */}
      <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
        <h2 className="text-base font-bold text-teal-deep">Public circle matching</h2>
        {queueStatus && queueStatus.status !== 'cancelled' && queueStatus.status !== 'error' ? (
          <div className="space-y-3 rounded-xl border border-teal/40 bg-paper p-4">
            <p className="text-sm font-semibold text-teal-deep">{queueStatus.message ?? 'Waiting in queue…'}</p>
            <div className="flex flex-wrap gap-2">
              {queueStatus.offerTwoPerson && (
                <Button onClick={acceptTwoPerson}>Start 2-person circle with Malar</Button>
              )}
              <Link
                to={`/viva?subject=${subjectCode}`}
                className="inline-flex min-h-11 items-center rounded-full border border-teal bg-surface px-4 text-xs font-semibold text-teal-deep hover:bg-paper"
              >
                Practice solo with Dr. Arivu
              </Link>
              <Button variant="outline" onClick={cancelQueue}>
                Cancel waiting
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-3">
            <Button onClick={joinPublicQueue} disabled={!user.canJoinPeerRooms}>
              Find a circle (~15–20 min)
            </Button>
            <Link
              to="/demo"
              className="inline-flex min-h-11 items-center rounded-full border border-line-strong bg-paper px-4 text-xs font-semibold text-ink hover:border-teal"
            >
              Try demo instead
            </Link>
          </div>
        )}
      </section>

      {/* Private circle */}
      <section className="grid grid-cols-1 gap-4 rounded-2xl border border-line bg-surface p-5 sm:grid-cols-2">
        <div className="space-y-3">
          <h2 className="text-base font-bold text-teal-deep">Create private circle</h2>
          {privateRoom ? (
            <div className="space-y-2 rounded-xl border border-amber/60 bg-amber-soft p-3 text-xs">
              <p>Share this code with 1–3 friends:</p>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-lg font-bold tracking-widest text-ink">
                  {privateRoom.joinCode}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(privateRoom.joinCode);
                    setCopied(true);
                  }}
                  className="inline-flex min-h-9 items-center gap-1 rounded-full border border-line-strong bg-surface px-3 text-xs font-semibold text-ink"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowQr((v) => !v)}
                  aria-expanded={showQr}
                  className="inline-flex min-h-9 items-center gap-1 rounded-full border border-teal bg-surface px-3 text-xs font-semibold text-teal-deep"
                >
                  <QrCodeIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  {showQr ? 'Hide QR' : 'Show QR code'}
                </button>
              </div>
              {showQr && (
                <div className="pt-2">
                  <QrCode
                    value={`${window.location.origin}/match?code=${privateRoom.joinCode}`}
                    label={`QR code to join private circle ${privateRoom.joinCode}`}
                  />
                </div>
              )}
              <Button
                variant="outline"
                onClick={() => navigate(`/room/${privateRoom.roomId}`, { state: { textOnly, muteChimes } })}
              >
                Open waiting room
              </Button>
            </div>
          ) : (
            <Button variant="outline" onClick={() => void createPrivateCircle()} disabled={!user.canJoinPeerRooms}>
              Generate join code
            </Button>
          )}
        </div>

        <form onSubmit={(e) => void joinPrivateCircle(e)} className="space-y-3">
          <h2 className="text-base font-bold text-teal-deep">Join with code</h2>
          <Input
            label="6-character code"
            placeholder="Enter join code"
            value={joinCodeInput}
            onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
            maxLength={6}
            required
          />
          <Button type="submit" disabled={!user.canJoinPeerRooms}>
            Join private circle
          </Button>
        </form>
      </section>

      {/* Mutual Practice Partners quick-invite panel */}
      <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
        <div>
          <h2 className="text-base font-bold text-teal-deep">Practice Partners</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Mutual partners only — pseudonym, avatar, and shared subject. Zero real names, emails,
            or phone numbers are ever shown.
          </p>
        </div>

        {partners.length > 0 ? (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {partners.map((p) => (
              <li
                key={p.partnerId}
                className="flex items-center justify-between gap-2 rounded-xl border border-line bg-paper p-3 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-teal bg-surface">
                    <AvatarGlyph glyph={p.avatar} className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-bold text-ink">{p.pseudonym}</p>
                    <p className="text-[11px] text-ink-muted">{p.sharedSubject}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void apiRequest(`/api/partners/${p.partnerId}`, { method: 'DELETE' }).then(() =>
                      setPartners((prev) => prev.filter((item) => item.partnerId !== p.partnerId)),
                    );
                  }}
                  className="inline-flex min-h-9 items-center rounded-full border border-line px-3 text-[11px] font-semibold text-brick hover:border-brick/50"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-ink-muted">
            No mutual practice partners yet. Add a peer from your Feedback page after a circle.
          </p>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (partnerPseudoInput.trim().length < 2) return;
            void apiRequest<{ message: string }>('/api/partners/request', {
              method: 'POST',
              body: {
                targetPseudonym: partnerPseudoInput.trim(),
                sharedSubject: currentSubject.code,
              },
            })
              .then((res) => {
                setPartnerNotice(res.message);
                setPartnerPseudoInput('');
                return apiRequest<unknown>('/api/partners').then((raw) =>
                  setPartners(PartnersListResponseSchema.parse(raw).partners),
                );
              })
              .catch(() => setPartnerNotice('Could not save partner request.'));
          }}
          className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center"
        >
          <input
            type="text"
            value={partnerPseudoInput}
            onChange={(e) => setPartnerPseudoInput(e.target.value)}
            placeholder="Add peer by circle pseudonym"
            aria-label="Add practice partner pseudonym"
            className="min-h-11 flex-1 rounded-lg border border-line-strong bg-paper px-3 text-xs text-ink focus:border-teal"
          />
          <Button type="submit" variant="outline">
            Request partner
          </Button>
        </form>
        {partnerNotice && (
          <p className="text-xs text-teal-deep" role="status">
            {partnerNotice}
          </p>
        )}
      </section>
    </div>
  );
}

import crypto from 'node:crypto';
import type { Server as SocketIOServer, Socket } from 'socket.io';
import {
  assignRolesForRound,
  BADGE_CATALOGUE,
  BadgeRoundStartPayloadSchema,
  BadgesRevealPayloadSchema,
  BadgeSubmitPayloadSchema,
  getTotalRoundsForGroup,
  MINUTES_IDLE_PURGE_MS,
  MINUTES_MAX_CHUNKS_PER_PARTICIPANT,
  MINUTES_MAX_CHUNKS_PER_ROOM,
  MinutesConsentUpdatePayloadSchema,
  MinutesStatePayloadSchema,
  MinutesStopPayloadSchema,
  RoomSnapshotSchema,
  SEEDED_PROMPTS,
  SOCKET_EVENTS,
  TranscriptUpdatePayloadSchema,
  TurnEndRequestSchema,
  QueueJoinPayloadSchema,
  type BadgeRoundPeer,
  type CircleRole,
  type MinutesStatePayload,
  type MinutesStatus,
  type MinutesTranscriptReliability,
  type PromptLevel,
  type QueueStatusPayload,
  type RoomParticipant,
  type RoomSnapshot,
  type TimerSyncPayload,
  type TranscriptEntry,
} from '@thunivu/shared';
import type { AppEnv } from '../config/env.js';
import type { SessionStore } from '../services/sessionStore.js';
import type { UserStore } from '../services/userStore.js';

const TURN_ORDER: Exclude<CircleRole, 'participant'>[] = [
  'explainer',
  'questioner',
  'summarizer',
];

const DEFAULT_DURATIONS: Record<Exclude<CircleRole, 'participant'>, number> = {
  explainer: 90,
  questioner: 60,
  summarizer: 45,
};

const TWO_PERSON_OFFER_MS_DEFAULT = 30_000;
const DISCONNECT_GRACE_MS_DEFAULT = 25_000;
const MALAR_PEER_ID = 'malar_bot';

interface QueueEntry {
  userId: string;
  socketId: string;
  displayName: string;
  avatar: string;
  subjectCode: string;
  unitId: string;
  level: PromptLevel;
  schoolMedium: string;
  textOnly: boolean;
  joinedAt: number;
  offerTimer: ReturnType<typeof setTimeout> | null;
  testFastTimers: boolean;
}

interface InternalParticipant {
  userId: string;
  sessionPeerId: string;
  displayName: string;
  avatar: string;
  role: CircleRole;
  isBot: boolean;
  connected: boolean;
  textOnly: boolean;
  socketId: string | null;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
}

export interface EphemeralMinutesChunk {
  chunkId: string;
  speakerPeerId: string;
  text: string;
  reliability: MinutesTranscriptReliability;
  reliabilityNote: string | null;
  durationSeconds: number;
  createdAt: number;
}

export interface InternalRoom {
  roomId: string;
  mode: 'public' | 'private';
  joinCode: string | null;
  scheduledSessionId: string | null;
  subjectCode: string;
  unitId: string;
  level: PromptLevel;
  status: 'waiting' | 'active' | 'ended';
  endReason: 'completed' | 'only_one_remaining' | 'manual_close' | null;
  participants: InternalParticipant[];
  currentRound: number; // 1-indexed when active
  totalRounds: number;
  activeTurnIndex: number; // 0: explainer, 1: questioner, 2: summarizer
  activePromptId: string | null;
  activePromptText: string | null;
  malarIsSummarizer: boolean;
  timerEndsAt: number | null;
  timerDurationSeconds: number;
  turnTimeout: ReturnType<typeof setTimeout> | null;
  transcript: TranscriptEntry[];
  fastTimers: boolean;
  // Ephemeral Minutes Box state (strictly off by default, purged after finalize or idle timeout)
  minutesStatus: MinutesStatus;
  minutesConsentedUserIds: Set<string>;
  minutesHistoricalConsentUserIds: Set<string>;
  minutesChunks: EphemeralMinutesChunk[];
  minutesFinalizeState: 'idle' | 'finalizing' | 'finalized';
  minutesPurgeTimer: ReturnType<typeof setTimeout> | null;
  minutesStoppedByName: string | null;
  minutesPauseReason: string | null;
}

export interface RoomManagerOptions {
  appEnv: AppEnv;
  userStore: UserStore;
  sessionStore: SessionStore;
  twoPersonOfferMs?: number;
  disconnectGraceMs?: number;
  minutesIdlePurgeMs?: number;
}

function makeJoinCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += chars[crypto.randomInt(0, chars.length)] ?? 'A';
  }
  return code;
}

function makeSessionPeerId(): string {
  return `peer_${crypto.randomBytes(6).toString('hex')}`;
}

export class RoomManager {
  private io: SocketIOServer | null = null;
  private queues = new Map<string, QueueEntry[]>();
  private rooms = new Map<string, InternalRoom>();
  private badgeSubmissions = new Map<string, Set<string>>();
  private badgeTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private badgeRevealed = new Set<string>();
  private joinCodeToRoomId = new Map<string, string>();
  private userToRoomId = new Map<string, string>();
  private readonly twoPersonOfferMs: number;
  private readonly disconnectGraceMs: number;
  private readonly minutesIdlePurgeMs: number;

  constructor(private readonly options: RoomManagerOptions) {
    this.twoPersonOfferMs = options.twoPersonOfferMs ?? TWO_PERSON_OFFER_MS_DEFAULT;
    this.disconnectGraceMs = options.disconnectGraceMs ?? DISCONNECT_GRACE_MS_DEFAULT;
    this.minutesIdlePurgeMs = options.minutesIdlePurgeMs ?? MINUTES_IDLE_PURGE_MS;
  }

  attachIO(io: SocketIOServer) {
    this.io = io;
    io.on('connection', (socket) => this.handleConnection(socket));
  }

  getRoomById(roomId: string): InternalRoom | undefined {
    return this.rooms.get(roomId);
  }

  isUserInRoom(roomId: string, userId: string): InternalParticipant | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    return room.participants.find((p) => !p.isBot && p.userId === userId) ?? null;
  }

  resolveTargetUserId(roomId: string, targetSessionPeerId: string): string | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    const target = room.participants.find(
      (p) => !p.isBot && p.sessionPeerId === targetSessionPeerId,
    );
    return target ? target.userId : null;
  }

  async createPrivateRoom(input: {
    userId: string;
    subjectCode: string;
    unitId: string;
    level: PromptLevel;
    textOnly: boolean;
    useRealName: boolean;
    scheduledSessionId?: string | null;
  }): Promise<{ roomId: string; joinCode: string; sessionPeerId: string }> {
    const user = await this.options.userStore.findById(input.userId);
    if (!user) throw new Error('USER_NOT_FOUND');
    if (!(user.consents.isAdultConfirmed && user.consents.audioProcessing && user.consents.analytics)) {
      throw new Error('ADULT_CONSENT_REQUIRED');
    }

    const roomId = `room_${crypto.randomUUID()}`;
    let joinCode = makeJoinCode();
    while (this.joinCodeToRoomId.has(joinCode)) {
      joinCode = makeJoinCode();
    }

    const sessionPeerId = makeSessionPeerId();
    const displayName = input.useRealName ? user.profile.name : user.pseudonym;

    const room: InternalRoom = {
      roomId,
      mode: 'private',
      joinCode,
      scheduledSessionId: input.scheduledSessionId ?? null,
      subjectCode: input.subjectCode,
      unitId: input.unitId,
      level: input.level,
      status: 'waiting',
      endReason: null,
      participants: [
        {
          userId: user.id,
          sessionPeerId,
          displayName,
          avatar: user.avatar,
          role: 'explainer',
          isBot: false,
          connected: true,
          textOnly: input.textOnly,
          socketId: null,
          disconnectTimer: null,
        },
      ],
      currentRound: 0,
      totalRounds: 1,
      activeTurnIndex: 0,
      activePromptId: null,
      activePromptText: null,
      malarIsSummarizer: false,
      timerEndsAt: null,
      timerDurationSeconds: 90,
      turnTimeout: null,
      transcript: [],
      fastTimers: false,
      minutesStatus: 'off',
      minutesConsentedUserIds: new Set(),
      minutesHistoricalConsentUserIds: new Set(),
      minutesChunks: [],
      minutesFinalizeState: 'idle',
      minutesPurgeTimer: null,
      minutesStoppedByName: null,
      minutesPauseReason: null,
    };

    this.rooms.set(roomId, room);
    this.joinCodeToRoomId.set(joinCode, roomId);
    this.userToRoomId.set(user.id, roomId);

    return { roomId, joinCode, sessionPeerId };
  }

  async joinPrivateRoom(input: {
    userId: string;
    joinCode: string;
    textOnly: boolean;
    useRealName: boolean;
  }): Promise<{ roomId: string; sessionPeerId: string }> {
    const user = await this.options.userStore.findById(input.userId);
    if (!user) throw new Error('USER_NOT_FOUND');
    if (!(user.consents.isAdultConfirmed && user.consents.audioProcessing && user.consents.analytics)) {
      throw new Error('ADULT_CONSENT_REQUIRED');
    }

    const roomId = this.joinCodeToRoomId.get(input.joinCode.toUpperCase());
    if (!roomId) throw new Error('ROOM_NOT_FOUND');
    const room = this.rooms.get(roomId);
    if (!room || room.status === 'ended') throw new Error('ROOM_NOT_FOUND');

    const existing = room.participants.find((p) => !p.isBot && p.userId === user.id);
    if (existing) {
      return { roomId, sessionPeerId: existing.sessionPeerId };
    }
    if (room.participants.filter((p) => !p.isBot).length >= 4) {
      throw new Error('ROOM_FULL');
    }

    const sessionPeerId = makeSessionPeerId();
    room.participants.push({
      userId: user.id,
      sessionPeerId,
      displayName: input.useRealName ? user.profile.name : user.pseudonym,
      avatar: user.avatar,
      role: 'questioner',
      isBot: false,
      connected: true,
      textOnly: input.textOnly,
      socketId: null,
      disconnectTimer: null,
    });
    this.userToRoomId.set(user.id, roomId);

    // Auto-pause Minutes Box when a new participant joins so EVERY participant must re-consent.
    // Keep minutesHistoricalConsentUserIds intact so prior consented participants still get summaries.
    if (room.minutesStatus === 'active' || room.minutesStatus === 'awaiting_consent') {
      room.minutesConsentedUserIds.clear();
      room.minutesStatus = 'paused';
      room.minutesPauseReason =
        'A new participant joined. Minutes Box is paused until everyone consents again.';
      this.emitMinutesState(room);
    }

    return { roomId, sessionPeerId };
  }

  async startPrivateRoom(roomId: string, requestingUserId: string): Promise<void> {
    const room = this.rooms.get(roomId);
    if (!room) throw new Error('ROOM_NOT_FOUND');
    if (!this.isUserInRoom(roomId, requestingUserId)) throw new Error('FORBIDDEN');
    const humanCount = room.participants.filter((p) => !p.isBot).length;
    if (humanCount < 2) throw new Error('NEED_MORE_PEERS');
    if (room.status === 'active') return;

    await this.activateRoom(room);
  }

  private buildQueueKey(subjectCode: string, unitId: string, schoolMedium: string): string {
    return `${subjectCode}:${unitId}:${schoolMedium}`;
  }

  private handleConnection(socket: Socket) {
    const userId = String(socket.data.userId ?? '');
    if (!userId) {
      socket.disconnect(true);
      return;
    }

    // Reconnect recovery if the user already belongs to an active room
    const existingRoomId = this.userToRoomId.get(userId);
    if (existingRoomId) {
      const room = this.rooms.get(existingRoomId);
      const member = room?.participants.find((p) => !p.isBot && p.userId === userId);
      if (room && member && room.status !== 'ended') {
        const wasDisconnected = !member.connected;
        if (member.disconnectTimer) {
          clearTimeout(member.disconnectTimer);
          member.disconnectTimer = null;
        }
        member.socketId = socket.id;
        member.connected = true;
        if (wasDisconnected) {
          this.pauseMinutesForReconnect(room, userId);
        }
        void socket.join(room.roomId);
        socket.emit(SOCKET_EVENTS.ROOM_JOINED, this.buildSnapshot(room, member.sessionPeerId));
        socket.emit(SOCKET_EVENTS.MINUTES_STATE, this.buildMinutesState(room));
        if (room.timerEndsAt) {
          socket.emit(SOCKET_EVENTS.TIMER_SYNC, this.buildTimerSync(room));
        }
      }
    }

    socket.on(SOCKET_EVENTS.QUEUE_JOIN, (rawPayload: unknown) => {
      void this.onQueueJoin(socket, userId, rawPayload);
    });

    socket.on('QUEUE_LEAVE', () => {
      this.removeUserFromQueues(userId);
      const status: QueueStatusPayload = { status: 'cancelled', offerTwoPerson: false };
      socket.emit(SOCKET_EVENTS.QUEUE_STATUS, status);
    });

    socket.on('QUEUE_ACCEPT_TWO_PERSON', () => {
      void this.onAcceptTwoPerson(userId);
    });

    socket.on('ROOM_ATTACH', (raw: unknown) => {
      const roomId =
        typeof raw === 'object' && raw !== null && 'roomId' in raw && typeof (raw as { roomId: unknown }).roomId === 'string'
          ? (raw as { roomId: string }).roomId
          : null;
      if (!roomId) return;
      const room = this.rooms.get(roomId);
      const member = room?.participants.find((p) => !p.isBot && p.userId === userId);
      if (!room || !member) return;
      const wasDisconnected = !member.connected;
      if (member.disconnectTimer) {
        clearTimeout(member.disconnectTimer);
        member.disconnectTimer = null;
      }
      member.socketId = socket.id;
      member.connected = true;
      if (wasDisconnected) {
        this.pauseMinutesForReconnect(room, userId);
      }
      void socket.join(room.roomId);
      socket.emit(SOCKET_EVENTS.ROOM_JOINED, this.buildSnapshot(room, member.sessionPeerId));
      socket.emit(SOCKET_EVENTS.MINUTES_STATE, this.buildMinutesState(room));
      if (room.timerEndsAt) {
        socket.emit(SOCKET_EVENTS.TIMER_SYNC, this.buildTimerSync(room));
      }
    });

    socket.on('PRIVATE_ROOM_START', (raw: unknown) => {
      const roomId =
        typeof raw === 'object' && raw !== null && 'roomId' in raw && typeof (raw as { roomId: unknown }).roomId === 'string'
          ? (raw as { roomId: string }).roomId
          : null;
      if (!roomId) return;
      void this.startPrivateRoom(roomId, userId).catch((err) => {
        socket.emit(SOCKET_EVENTS.QUEUE_STATUS, {
          status: 'error',
          offerTwoPerson: false,
          message: err instanceof Error ? err.message : 'Unable to start private room.',
        } satisfies QueueStatusPayload);
      });
    });

    socket.on(SOCKET_EVENTS.TRANSCRIPT_UPDATE, (rawPayload: unknown) => {
      void this.onTranscriptUpdate(userId, rawPayload);
    });

    socket.on(SOCKET_EVENTS.TURN_END, (rawPayload: unknown) => {
      void this.onTurnEnd(userId, rawPayload);
    });

    socket.on(SOCKET_EVENTS.BADGE_SUBMIT, (rawPayload: unknown) => {
      void this.onBadgeSubmit(userId, rawPayload);
    });

    socket.on(SOCKET_EVENTS.MINUTES_CONSENT_UPDATE, (rawPayload: unknown) => {
      const parsed = MinutesConsentUpdatePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      this.setMinutesConsent(parsed.data.roomId, userId, parsed.data.consent);
    });

    socket.on(SOCKET_EVENTS.MINUTES_STOP, (rawPayload: unknown) => {
      const parsed = MinutesStopPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      this.stopMinutes(parsed.data.roomId, userId);
    });

    socket.on('ROOM_LEAVE_PERMANENT', (raw: unknown) => {
      const roomId =
        typeof raw === 'object' && raw !== null && 'roomId' in raw && typeof (raw as { roomId: unknown }).roomId === 'string'
          ? (raw as { roomId: string }).roomId
          : null;
      if (!roomId) return;
      void this.handlePermanentLeave(roomId, userId);
    });

    socket.on('disconnect', () => {
      this.removeUserFromQueues(userId);
      const roomId = this.userToRoomId.get(userId);
      if (!roomId) return;
      const room = this.rooms.get(roomId);
      const member = room?.participants.find((p) => !p.isBot && p.userId === userId);
      if (!room || !member || room.status === 'ended') return;
      if (member.socketId !== socket.id) return;

      member.connected = false;
      member.disconnectTimer = setTimeout(() => {
        void this.handlePermanentLeave(roomId, userId);
      }, this.disconnectGraceMs);
    });
  }

  private async onQueueJoin(socket: Socket, userId: string, rawPayload: unknown) {
    const parsed = QueueJoinPayloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      socket.emit(SOCKET_EVENTS.QUEUE_STATUS, {
        status: 'error',
        offerTwoPerson: false,
        message: 'Invalid queue request payload.',
      } satisfies QueueStatusPayload);
      return;
    }

    const user = await this.options.userStore.findById(userId);
    if (!user) {
      socket.emit(SOCKET_EVENTS.QUEUE_STATUS, {
        status: 'error',
        offerTwoPerson: false,
        message: 'Account not found.',
      } satisfies QueueStatusPayload);
      return;
    }

    if (!(user.consents.isAdultConfirmed && user.consents.audioProcessing && user.consents.analytics)) {
      socket.emit(SOCKET_EVENTS.QUEUE_STATUS, {
        status: 'error',
        offerTwoPerson: false,
        message: 'Live peer rooms require 18+ confirmation and audio/analytics consents. Try solo demo or AI Viva instead.',
      } satisfies QueueStatusPayload);
      return;
    }

    this.removeUserFromQueues(userId);

    const data = parsed.data;
    const queueKey = this.buildQueueKey(data.subjectCode, data.unitId, data.schoolMedium);
    const list = this.queues.get(queueKey) ?? [];
    const allowFastTimers =
      this.options.appEnv.NODE_ENV !== 'production' && Boolean(data.testFastTimers);

    const entry: QueueEntry = {
      userId: user.id,
      socketId: socket.id,
      displayName: data.useRealName ? user.profile.name : user.pseudonym,
      avatar: user.avatar,
      subjectCode: data.subjectCode,
      unitId: data.unitId,
      level: data.level,
      schoolMedium: data.schoolMedium,
      textOnly: data.textOnly,
      joinedAt: Date.now(),
      offerTimer: null,
      testFastTimers: allowFastTimers,
    };

    list.push(entry);
    this.queues.set(queueKey, list);

    if (list.length >= 3) {
      const matched = list.splice(0, Math.min(4, list.length));
      this.clearOfferTimers(matched);
      if (list.length === 0) this.queues.delete(queueKey);
      await this.createAndStartMatchedRoom(matched, 'public');
      return;
    }

    // Broadcast waiting positions
    list.forEach((item, idx) => {
      this.io?.to(item.socketId).emit(SOCKET_EVENTS.QUEUE_STATUS, {
        status: 'waiting',
        queueKey,
        position: idx + 1,
        waitingCount: list.length,
        offerTwoPerson: false,
        message:
          list.length === 2
            ? '2 students waiting — matching a 3rd peer or offering a 2-person room shortly.'
            : 'Finding peers in your subject and unit…',
      } satisfies QueueStatusPayload);
    });

    if (list.length === 2) {
      const timer = setTimeout(() => {
        const current = this.queues.get(queueKey);
        if (!current || current.length !== 2) return;
        for (const item of current) {
          this.io?.to(item.socketId).emit(SOCKET_EVENTS.QUEUE_STATUS, {
            status: 'two_person_offer',
            queueKey,
            waitingCount: 2,
            offerTwoPerson: true,
            message: 'Start a 2-person circle now with Malar as Summarizer, or keep waiting.',
          } satisfies QueueStatusPayload);
        }
      }, this.twoPersonOfferMs);
      entry.offerTimer = timer;
    }
  }

  private async onAcceptTwoPerson(userId: string) {
    for (const [queueKey, list] of this.queues.entries()) {
      const hasUser = list.some((entry) => entry.userId === userId);
      if (!hasUser) continue;
      if (list.length < 2) {
        // Never start a 1-person room.
        const single = list[0];
        if (single) {
          this.io?.to(single.socketId).emit(SOCKET_EVENTS.QUEUE_STATUS, {
            status: 'waiting',
            queueKey,
            waitingCount: 1,
            offerTwoPerson: false,
            message: 'At least 2 people are needed for a circle. Keep waiting or try the solo AI Viva Simulator.',
          } satisfies QueueStatusPayload);
        }
        return;
      }

      const matched = list.splice(0, 2);
      this.clearOfferTimers(matched);
      if (list.length === 0) this.queues.delete(queueKey);
      await this.createAndStartMatchedRoom(matched, 'public');
      return;
    }
  }

  private clearOfferTimers(entries: QueueEntry[]) {
    for (const entry of entries) {
      if (entry.offerTimer) {
        clearTimeout(entry.offerTimer);
        entry.offerTimer = null;
      }
    }
  }

  private removeUserFromQueues(userId: string) {
    for (const [queueKey, list] of this.queues.entries()) {
      const idx = list.findIndex((item) => item.userId === userId);
      if (idx === -1) continue;
      const [removed] = list.splice(idx, 1);
      if (removed?.offerTimer) clearTimeout(removed.offerTimer);
      if (list.length === 0) {
        this.queues.delete(queueKey);
      }
    }
  }

  private async createAndStartMatchedRoom(entries: QueueEntry[], mode: 'public' | 'private') {
    const first = entries[0]!;
    const roomId = `room_${crypto.randomUUID()}`;
    const participants: InternalParticipant[] = entries.map((entry) => ({
      userId: entry.userId,
      sessionPeerId: makeSessionPeerId(),
      displayName: entry.displayName,
      avatar: entry.avatar,
      role: 'explainer',
      isBot: false,
      connected: true,
      textOnly: entry.textOnly,
      socketId: entry.socketId,
      disconnectTimer: null,
    }));

    const room: InternalRoom = {
      roomId,
      mode,
      joinCode: null,
      scheduledSessionId: null,
      subjectCode: first.subjectCode,
      unitId: first.unitId,
      level: first.level,
      status: 'waiting',
      endReason: null,
      participants,
      currentRound: 0,
      totalRounds: getTotalRoundsForGroup(participants.length),
      activeTurnIndex: 0,
      activePromptId: null,
      activePromptText: null,
      malarIsSummarizer: participants.length === 2,
      timerEndsAt: null,
      timerDurationSeconds: 90,
      turnTimeout: null,
      transcript: [],
      fastTimers: entries.some((e) => e.testFastTimers),
      minutesStatus: 'off',
      minutesConsentedUserIds: new Set(),
      minutesHistoricalConsentUserIds: new Set(),
      minutesChunks: [],
      minutesFinalizeState: 'idle',
      minutesPurgeTimer: null,
      minutesStoppedByName: null,
      minutesPauseReason: null,
    };

    this.rooms.set(roomId, room);
    for (const p of participants) {
      this.userToRoomId.set(p.userId, roomId);
      if (p.socketId) {
        const sock = this.io?.sockets.sockets.get(p.socketId);
        void sock?.join(roomId);
      }
    }

    await this.activateRoom(room);
  }

  private async activateRoom(room: InternalRoom) {
    const humanParticipants = room.participants.filter((p) => !p.isBot);
    room.status = 'active';
    room.totalRounds = getTotalRoundsForGroup(humanParticipants.length);
    room.malarIsSummarizer = humanParticipants.length === 2;
    room.currentRound = 1;
    room.activeTurnIndex = 0;

    await this.options.sessionStore.createSession({
      roomId: room.roomId,
      mode: room.mode,
      subjectCode: room.subjectCode,
      unitId: room.unitId,
      level: room.level,
      participants: humanParticipants.map((p) => ({
        userId: p.userId,
        sessionPeerId: p.sessionPeerId,
        displayName: p.displayName,
        avatar: p.avatar,
        textOnly: p.textOnly,
      })),
    });

    this.appendMalarMessage(
      room,
      room.malarIsSummarizer
        ? 'Welcome! Because this is a 2-person circle, I (Malar) will take the Summarizer role so both of you can explain and ask questions.'
        : `Welcome to your ${humanParticipants.length}-person circle! Everyone will explain once. No scores are shown while you speak.`,
    );

    this.assignRoundRolesAndPrompt(room);

    // Notify each participant with their personal sessionPeerId (no userId/email!)
    for (const p of humanParticipants) {
      if (p.socketId) {
        this.io?.to(p.socketId).emit(SOCKET_EVENTS.QUEUE_STATUS, {
          status: 'matched',
          offerTwoPerson: false,
          roomId: room.roomId,
        } satisfies QueueStatusPayload);
        this.io?.to(p.socketId).emit(
          SOCKET_EVENTS.ROOM_JOINED,
          this.buildSnapshot(room, p.sessionPeerId),
        );
      }
    }

    this.emitRoundAndTurnStart(room);
  }

  private assignRoundRolesAndPrompt(room: InternalRoom) {
    const humans = room.participants.filter((p) => !p.isBot);
    const assignments = assignRolesForRound(
      humans.map((h) => h.sessionPeerId),
      room.currentRound - 1,
    );
    for (const a of assignments) {
      const target = humans.find((h) => h.sessionPeerId === a.participantId);
      if (target) target.role = a.role;
    }

    const candidates = SEEDED_PROMPTS.filter(
      (p) => p.subjectCode === room.subjectCode && p.level === room.level,
    );
    const pool = candidates.length > 0 ? candidates : SEEDED_PROMPTS;
    const prompt = pool[(room.currentRound - 1) % pool.length] ?? SEEDED_PROMPTS[0]!;
    room.activePromptId = prompt.id;
    room.activePromptText = prompt.promptText;
  }

  private getTurnDurationSeconds(room: InternalRoom, role: Exclude<CircleRole, 'participant'>): number {
    if (room.fastTimers) return 2;
    return DEFAULT_DURATIONS[role];
  }

  private emitRoundAndTurnStart(room: InternalRoom) {
    const activeRole = TURN_ORDER[room.activeTurnIndex] ?? 'explainer';
    const isLastRound = room.currentRound === room.totalRounds;

    if (room.activeTurnIndex === 0 && isLastRound) {
      this.appendMalarMessage(room, 'Last round – focus on being clear and organized.');
    }

    this.io?.to(room.roomId).emit(SOCKET_EVENTS.ROUND_START, {
      roomId: room.roomId,
      roundNumber: room.currentRound,
      totalRounds: room.totalRounds,
      isLastRound,
    });

    this.io?.to(room.roomId).emit(SOCKET_EVENTS.ROLE_ASSIGN, {
      roomId: room.roomId,
      assignments: room.participants.map((p) => ({
        sessionPeerId: p.sessionPeerId,
        displayName: p.displayName,
        role: p.role,
      })),
      malarIsSummarizer: room.malarIsSummarizer,
    });

    this.io?.to(room.roomId).emit(SOCKET_EVENTS.PROMPT_ASSIGN, {
      roomId: room.roomId,
      promptId: room.activePromptId,
      promptText: room.activePromptText,
      roundNumber: room.currentRound,
    });

    this.startTurnTimer(room, activeRole);
  }

  private startTurnTimer(room: InternalRoom, activeRole: Exclude<CircleRole, 'participant'>) {
    if (room.turnTimeout) {
      clearTimeout(room.turnTimeout);
      room.turnTimeout = null;
    }

    // In 2-person rooms, Malar performs the Summarizer turn automatically.
    if (activeRole === 'summarizer' && room.malarIsSummarizer) {
      this.appendMalarMessage(
        room,
        'In summary, we heard a clear explanation and a thoughtful follow-up question. Great work both of you!',
      );
      this.io?.to(room.roomId).emit(SOCKET_EVENTS.TURN_END, {
        roomId: room.roomId,
        roundNumber: room.currentRound,
        role: 'summarizer',
        speakerPeerId: MALAR_PEER_ID,
      });
      void this.advanceAfterTurn(room);
      return;
    }

    const activeSpeaker = room.participants.find((p) => !p.isBot && p.role === activeRole);
    const durationSeconds = this.getTurnDurationSeconds(room, activeRole);
    const now = Date.now();
    room.timerDurationSeconds = durationSeconds;
    room.timerEndsAt = now + durationSeconds * 1000;

    this.io?.to(room.roomId).emit(SOCKET_EVENTS.TURN_START, {
      roomId: room.roomId,
      roundNumber: room.currentRound,
      role: activeRole,
      speakerPeerId: activeSpeaker?.sessionPeerId ?? null,
      speakerName: activeSpeaker?.displayName ?? 'Peer',
    });

    this.io?.to(room.roomId).emit(SOCKET_EVENTS.TIMER_SYNC, this.buildTimerSync(room));

    room.turnTimeout = setTimeout(() => {
      this.io?.to(room.roomId).emit(SOCKET_EVENTS.TURN_END, {
        roomId: room.roomId,
        roundNumber: room.currentRound,
        role: activeRole,
        speakerPeerId: activeSpeaker?.sessionPeerId ?? null,
      });
      void this.advanceAfterTurn(room);
    }, durationSeconds * 1000);
  }

  private async onTranscriptUpdate(userId: string, rawPayload: unknown) {
    const parsed = TranscriptUpdatePayloadSchema.safeParse(rawPayload);
    if (!parsed.success) return;
    const room = this.rooms.get(parsed.data.roomId);
    if (!room || room.status !== 'active') return;
    const member = this.isUserInRoom(room.roomId, userId);
    if (!member) return;

    const entry: TranscriptEntry = {
      id: crypto.randomUUID(),
      turnId: parsed.data.turnId,
      isInterim: Boolean(parsed.data.isInterim),
      roundNumber: room.currentRound,
      sessionPeerId: member.sessionPeerId,
      speakerName: member.displayName,
      role: member.role,
      text: parsed.data.text,
      isBot: false,
      createdAt: Date.now(),
    };

    // Replace existing interim/final line in place when turnId matches
    if (entry.turnId) {
      const existingIdx = room.transcript.findIndex((item) => item.turnId === entry.turnId);
      if (existingIdx !== -1) {
        room.transcript[existingIdx] = {
          ...room.transcript[existingIdx]!,
          text: entry.text,
          isInterim: entry.isInterim,
        };
        this.io?.to(room.roomId).emit(SOCKET_EVENTS.TRANSCRIPT_UPDATE, {
          roomId: room.roomId,
          entry: room.transcript[existingIdx],
        });
        if (!entry.isInterim) {
          await this.options.sessionStore.appendTurn({
            roomId: room.roomId,
            roundNumber: room.currentRound,
            sessionPeerId: member.sessionPeerId,
            userId: member.userId,
            role: member.role,
            text: parsed.data.text,
            durationSeconds: room.timerDurationSeconds,
          });
        }
        return;
      }
    }

    room.transcript.push(entry);
    this.io?.to(room.roomId).emit(SOCKET_EVENTS.TRANSCRIPT_UPDATE, {
      roomId: room.roomId,
      entry,
    });

    if (!entry.isInterim) {
      await this.options.sessionStore.appendTurn({
        roomId: room.roomId,
        roundNumber: room.currentRound,
        sessionPeerId: member.sessionPeerId,
        userId: member.userId,
        role: member.role,
        text: parsed.data.text,
        durationSeconds: room.timerDurationSeconds,
      });
    }
  }

  private async onTurnEnd(userId: string, rawPayload: unknown) {
    const parsed = TurnEndRequestSchema.safeParse(rawPayload);
    if (!parsed.success) return;
    const room = this.rooms.get(parsed.data.roomId);
    if (!room || room.status !== 'active') return;
    const member = this.isUserInRoom(room.roomId, userId);
    if (!member) return;

    const activeRole = TURN_ORDER[room.activeTurnIndex] ?? 'explainer';
    if (member.role !== activeRole) return;

    if (parsed.data.text && parsed.data.text.trim().length > 0) {
      await this.onTranscriptUpdate(userId, { roomId: room.roomId, text: parsed.data.text });
    }

    if (room.turnTimeout) {
      clearTimeout(room.turnTimeout);
      room.turnTimeout = null;
    }

    this.io?.to(room.roomId).emit(SOCKET_EVENTS.TURN_END, {
      roomId: room.roomId,
      roundNumber: room.currentRound,
      role: activeRole,
      speakerPeerId: member.sessionPeerId,
    });

    await this.advanceAfterTurn(room);
  }

  private async advanceAfterTurn(room: InternalRoom) {
    if (room.status !== 'active') return;

    if (room.activeTurnIndex < 2) {
      room.activeTurnIndex += 1;
      const nextRole = TURN_ORDER[room.activeTurnIndex] ?? 'summarizer';
      this.startTurnTimer(room, nextRole);
      return;
    }

    this.io?.to(room.roomId).emit(SOCKET_EVENTS.ROUND_END, {
      roomId: room.roomId,
      roundNumber: room.currentRound,
      totalRounds: room.totalRounds,
    });

    if (room.currentRound < room.totalRounds) {
      room.currentRound += 1;
      room.activeTurnIndex = 0;
      this.assignRoundRolesAndPrompt(room);
      this.emitRoundAndTurnStart(room);
      return;
    }

    await this.endRoom(room, 'completed');
  }

  async handlePermanentLeave(roomId: string, userId: string) {
    const room = this.rooms.get(roomId);
    if (!room || room.status === 'ended') return;
    const idx = room.participants.findIndex((p) => !p.isBot && p.userId === userId);
    if (idx === -1) return;

    const [removed] = room.participants.splice(idx, 1);
    if (removed?.disconnectTimer) clearTimeout(removed.disconnectTimer);
    this.userToRoomId.delete(userId);

    // Remove leaving peer from live Minutes consent set
    room.minutesConsentedUserIds.delete(userId);
    if (room.minutesStatus === 'active' || room.minutesStatus === 'awaiting_consent') {
      this.emitMinutesState(room);
    }

    const remainingHumans = room.participants.filter((p) => !p.isBot);

    if (remainingHumans.length === 2) {
      room.malarIsSummarizer = true;
      room.totalRounds = Math.max(room.currentRound, 2);
      this.appendMalarMessage(
        room,
        `${removed?.displayName ?? 'A peer'} left the circle. Malar will now act as Summarizer so you both can finish.`,
      );
      this.io?.to(room.roomId).emit(SOCKET_EVENTS.PEER_LEFT, {
        roomId: room.roomId,
        sessionPeerId: removed?.sessionPeerId ?? '',
        displayName: removed?.displayName ?? 'Peer',
        permanent: true,
        malarIsSummarizer: true,
        remainingHumans: 2,
        message: 'A peer left. Malar has taken the Summarizer role.',
      });
      if (room.status === 'active') {
        this.assignRoundRolesAndPrompt(room);
        this.emitRoundAndTurnStart(room);
      }
      return;
    }

    if (remainingHumans.length <= 1) {
      this.io?.to(room.roomId).emit(SOCKET_EVENTS.PEER_LEFT, {
        roomId: room.roomId,
        sessionPeerId: removed?.sessionPeerId ?? '',
        displayName: removed?.displayName ?? 'Peer',
        permanent: true,
        malarIsSummarizer: false,
        remainingHumans: remainingHumans.length,
        message: 'Only one person remains. Ending the circle — try matching again or practice in the solo AI Viva Simulator.',
      });
      await this.endRoom(room, 'only_one_remaining');
    }
  }

  private async endRoom(
    room: InternalRoom,
    reason: 'completed' | 'only_one_remaining' | 'manual_close',
  ) {
    if (room.turnTimeout) {
      clearTimeout(room.turnTimeout);
      room.turnTimeout = null;
    }
    room.status = 'ended';
    room.endReason = reason;
    room.timerEndsAt = null;
    if (room.joinCode) {
      this.joinCodeToRoomId.delete(room.joinCode);
    }

    for (const p of room.participants) {
      if (p.disconnectTimer) clearTimeout(p.disconnectTimer);
      if (this.userToRoomId.get(p.userId) === room.roomId) {
        this.userToRoomId.delete(p.userId);
      }
    }

    await this.options.sessionStore.endSession(room.roomId, reason);

    // Halt any new Minutes Box capture when the room ends, keeping already-consented
    // chunks eligible for idempotent finalize until the idle auto-purge timer fires.
    if (room.minutesStatus === 'active' || room.minutesStatus === 'awaiting_consent') {
      room.minutesStatus = 'stopped';
      room.minutesStoppedByName = 'Session ended';
      this.emitMinutesState(room);
    }
    this.scheduleMinutesPurge(room);

    // Emit final room state
    for (const p of room.participants) {
      if (p.socketId) {
        this.io?.to(p.socketId).emit(
          SOCKET_EVENTS.ROOM_JOINED,
          this.buildSnapshot(room, p.sessionPeerId),
        );
      }
    }

    // Start the anonymous positive-only Badge Round when completed with >=2 humans
    const humans = room.participants.filter((p) => !p.isBot);
    if (reason === 'completed' && humans.length >= 2) {
      this.startBadgeRound(room);
    }
  }

  private startBadgeRound(room: InternalRoom) {
    const humans = room.participants.filter((p) => !p.isBot);
    const durationSeconds = room.fastTimers ? 3 : 90;
    const now = Date.now();
    const endsAt = now + durationSeconds * 1000;
    this.badgeSubmissions.set(room.roomId, new Set());

    for (const receiver of humans) {
      if (!receiver.socketId) continue;
      const peers: BadgeRoundPeer[] = humans
        .filter((p) => p.userId !== receiver.userId)
        .map((p) => ({
          sessionPeerId: p.sessionPeerId,
          displayName: p.displayName,
          avatar: p.avatar,
          role: p.role,
          suggestedBadgeIds: BADGE_CATALOGUE.filter(
            (b) => b.role_hint === p.role || b.role_hint === 'any',
          ).map((b) => b.id),
        }));

      const payload = BadgeRoundStartPayloadSchema.parse({
        roomId: room.roomId,
        endsAt,
        serverNow: now,
        durationSeconds,
        peers,
        isTwoPersonRoom: humans.length === 2,
        note:
          humans.length === 2
            ? 'Give one positive badge (optional). Note: in a 2-person circle, anonymity is nominal.'
            : 'Pick one positive badge per peer (optional). All badges reveal together anonymously.',
      });

      this.io?.to(receiver.socketId).emit(SOCKET_EVENTS.BADGE_ROUND_START, payload);
    }

    const timer = setTimeout(() => {
      void this.revealBadges(room);
    }, durationSeconds * 1000);
    this.badgeTimers.set(room.roomId, timer);
  }

  private async onBadgeSubmit(userId: string, rawPayload: unknown) {
    const parsed = BadgeSubmitPayloadSchema.safeParse(rawPayload);
    if (!parsed.success) return;
    const room = this.rooms.get(parsed.data.roomId);
    if (!room || this.badgeRevealed.has(room.roomId)) return;

    const giver = room.participants.find((p) => !p.isBot && p.userId === userId);
    if (!giver) return;

    const humans = room.participants.filter((p) => !p.isBot);
    const topic = room.activePromptText ?? room.subjectCode;

    for (const item of parsed.data.awards) {
      const recipient = humans.find((p) => p.sessionPeerId === item.recipientSessionPeerId);
      if (!recipient) continue;
      // Reject self-badging and duplicates (also enforced by store unique key)
      if (recipient.userId === giver.userId) continue;

      await this.options.sessionStore.saveBadgeAward({
        sessionId: room.roomId,
        giverUserId: giver.userId,
        recipientUserId: recipient.userId,
        badgeTypeId: item.badgeTypeId,
        topic,
        isTwoPersonRoom: humans.length === 2,
      });
    }

    const submitted = this.badgeSubmissions.get(room.roomId) ?? new Set<string>();
    submitted.add(giver.userId);
    this.badgeSubmissions.set(room.roomId, submitted);

    if (submitted.size >= humans.length) {
      await this.revealBadges(room);
    }
  }

  private async revealBadges(room: InternalRoom) {
    if (this.badgeRevealed.has(room.roomId)) return;
    this.badgeRevealed.add(room.roomId);

    const timer = this.badgeTimers.get(room.roomId);
    if (timer) {
      clearTimeout(timer);
      this.badgeTimers.delete(room.roomId);
    }

    const humans = room.participants.filter((p) => !p.isBot);
    for (const recipient of humans) {
      if (!recipient.socketId) continue;
      const badges = await this.options.sessionStore.listPublicBadgesForRecipient(
        recipient.userId,
        room.roomId,
      );
      const payload = BadgesRevealPayloadSchema.parse({
        roomId: room.roomId,
        badges,
        note:
          badges.length === 0
            ? 'Everyone gets appreciated for showing up today. See your session feedback next.'
            : humans.length === 2
              ? 'From a peer (anonymity is nominal in a 2-person circle).'
              : 'Revealed anonymously — giver names are never shown.',
      });
      this.io?.to(recipient.socketId).emit(SOCKET_EVENTS.BADGES_REVEAL, payload);
    }
  }

  private appendMalarMessage(room: InternalRoom, text: string) {
    const entry: TranscriptEntry = {
      id: crypto.randomUUID(),
      isInterim: false,
      roundNumber: Math.max(1, room.currentRound),
      sessionPeerId: MALAR_PEER_ID,
      speakerName: 'Malar (Moderator)',
      role: 'guide',
      text,
      isBot: true,
      createdAt: Date.now(),
    };
    room.transcript.push(entry);
    this.io?.to(room.roomId).emit(SOCKET_EVENTS.TRANSCRIPT_UPDATE, {
      roomId: room.roomId,
      entry,
    });
  }

  private buildTimerSync(room: InternalRoom): TimerSyncPayload {
    return {
      roomId: room.roomId,
      endsAt: room.timerEndsAt ?? Date.now(),
      serverNow: Date.now(),
      durationSeconds: room.timerDurationSeconds,
      lowTimeWarningSeconds: 20,
    };
  }

  // ---------- Phase 1: Minutes Box consent, ephemeral chunks & RAM hygiene ----------

  private buildMinutesState(room: InternalRoom): MinutesStatePayload {
    const humans = room.participants.filter((p) => !p.isBot);
    const consentedPeerIds = humans
      .filter((p) => room.minutesConsentedUserIds.has(p.userId))
      .map((p) => p.sessionPeerId);

    return MinutesStatePayloadSchema.parse({
      roomId: room.roomId,
      status: room.minutesStatus,
      consentedPeerIds,
      consentedCount: consentedPeerIds.length,
      totalHumans: humans.length,
      chunkCount: room.minutesChunks.length,
      maxChunks: MINUTES_MAX_CHUNKS_PER_ROOM,
      hasPriorChunks: room.minutesChunks.length > 0,
      stopBehavior: 'halt_new_keep_prior',
      stoppedByDisplayName: room.minutesStoppedByName,
      pauseReason: room.minutesPauseReason,
    });
  }

  private emitMinutesState(room: InternalRoom) {
    this.io?.to(room.roomId).emit(SOCKET_EVENTS.MINUTES_STATE, this.buildMinutesState(room));
  }

  private pauseMinutesForReconnect(room: InternalRoom, _userId: string) {
    if (room.minutesStatus !== 'active' && room.minutesStatus !== 'awaiting_consent') return;
    // Clear live consent for every participant so everyone must explicitly re-consent.
    // Keep minutesHistoricalConsentUserIds intact so prior consented participants still get summaries.
    room.minutesConsentedUserIds.clear();
    room.minutesStatus = 'paused';
    room.minutesPauseReason =
      'A participant reconnected. Minutes Box is paused until everyone consents again.';
    this.emitMinutesState(room);
  }

  private scheduleMinutesPurge(room: InternalRoom) {
    if (room.minutesPurgeTimer) {
      clearTimeout(room.minutesPurgeTimer);
    }
    if (room.minutesChunks.length === 0 && room.minutesHistoricalConsentUserIds.size === 0) {
      room.minutesPurgeTimer = null;
      return;
    }
    room.minutesPurgeTimer = setTimeout(() => {
      this.purgeMinutesMemory(room.roomId);
    }, this.minutesIdlePurgeMs);
    room.minutesPurgeTimer.unref?.();
  }

  getMinutesState(roomId: string): MinutesStatePayload | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    return this.buildMinutesState(room);
  }

  hasMinutesConsentHistory(roomId: string, userId: string): boolean {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    return room.minutesHistoricalConsentUserIds.has(userId);
  }

  setMinutesConsent(roomId: string, userId: string, consent: boolean): MinutesStatePayload | null {
    const room = this.rooms.get(roomId);
    if (!room || room.status === 'ended') return null;
    const member = room.participants.find((p) => !p.isBot && p.userId === userId);
    if (!member) return null;

    if (!consent) {
      room.minutesConsentedUserIds.delete(userId);
      if (room.minutesStatus === 'active') {
        room.minutesStatus = 'stopped';
        room.minutesStoppedByName = member.displayName;
        room.minutesPauseReason = null;
        this.scheduleMinutesPurge(room);
      } else if (room.minutesConsentedUserIds.size === 0) {
        room.minutesStatus = 'off';
        room.minutesPauseReason = null;
      } else {
        room.minutesStatus = 'awaiting_consent';
      }
      const state = this.buildMinutesState(room);
      this.emitMinutesState(room);
      return state;
    }

    room.minutesConsentedUserIds.add(userId);
    room.minutesStoppedByName = null;

    const humans = room.participants.filter((p) => !p.isBot);
    const allConsented =
      humans.length >= 2 && humans.every((p) => room.minutesConsentedUserIds.has(p.userId));

    if (allConsented) {
      room.minutesStatus = 'active';
      room.minutesPauseReason = null;
      for (const h of humans) {
        room.minutesHistoricalConsentUserIds.add(h.userId);
      }
    } else {
      room.minutesStatus = 'awaiting_consent';
    }

    const state = this.buildMinutesState(room);
    this.emitMinutesState(room);
    return state;
  }

  /** Any participant can stop Minutes Box immediately (halts new capture, keeps prior consented chunks). */
  stopMinutes(roomId: string, userId: string): MinutesStatePayload | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    const member = room.participants.find((p) => !p.isBot && p.userId === userId);
    if (!member) return null;

    room.minutesConsentedUserIds.delete(userId);
    room.minutesStatus = 'stopped';
    room.minutesStoppedByName = member.displayName;
    room.minutesPauseReason = null;
    this.scheduleMinutesPurge(room);

    const state = this.buildMinutesState(room);
    this.emitMinutesState(room);
    return state;
  }

  canAcceptMinutesChunk(
    roomId: string,
    userId: string,
  ): { ok: true } | { ok: false; code: string; message: string } {
    const room = this.rooms.get(roomId);
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found.' };
    }
    const member = room.participants.find((p) => !p.isBot && p.userId === userId);
    if (!member) {
      return { ok: false, code: 'FORBIDDEN', message: 'Not a participant in this room.' };
    }
    if (room.status === 'ended') {
      return { ok: false, code: 'ROOM_ENDED', message: 'Room has already ended.' };
    }
    const humans = room.participants.filter((p) => !p.isBot);
    const unanimous =
      humans.length >= 2 && humans.every((p) => room.minutesConsentedUserIds.has(p.userId));
    if (room.minutesStatus !== 'active' || !unanimous) {
      return {
        ok: false,
        code: 'CONSENT_REQUIRED',
        message: 'Minutes Box requires consent from every participant in the room.',
      };
    }
    if (room.minutesChunks.length >= MINUTES_MAX_CHUNKS_PER_ROOM) {
      return {
        ok: false,
        code: 'CHUNK_CAP_REACHED',
        message: 'Minutes Box reached the maximum number of audio chunks for this circle.',
      };
    }
    const memberChunkCount = room.minutesChunks.filter(
      (c) => c.speakerPeerId === member.sessionPeerId,
    ).length;
    if (memberChunkCount >= MINUTES_MAX_CHUNKS_PER_PARTICIPANT) {
      return {
        ok: false,
        code: 'PARTICIPANT_CHUNK_CAP_REACHED',
        message: 'You have reached the maximum number of audio chunks for this circle.',
      };
    }
    return { ok: true };
  }

  recordMinutesChunk(
    roomId: string,
    chunk: EphemeralMinutesChunk,
  ): { ok: true; chunkCount: number } | { ok: false; code: string; message: string } {
    const room = this.rooms.get(roomId);
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found.' };
    }
    const humans = room.participants.filter((p) => !p.isBot);
    const unanimous =
      humans.length >= 2 && humans.every((p) => room.minutesConsentedUserIds.has(p.userId));
    if (room.minutesStatus !== 'active' || !unanimous) {
      return {
        ok: false,
        code: 'CONSENT_REQUIRED',
        message: 'Capture stopped or consent withdrawn; chunk discarded.',
      };
    }
    if (room.minutesChunks.length >= MINUTES_MAX_CHUNKS_PER_ROOM) {
      return {
        ok: false,
        code: 'CHUNK_CAP_REACHED',
        message: 'Maximum chunks reached for this circle.',
      };
    }
    const speakerChunkCount = room.minutesChunks.filter(
      (c) => c.speakerPeerId === chunk.speakerPeerId,
    ).length;
    if (speakerChunkCount >= MINUTES_MAX_CHUNKS_PER_PARTICIPANT) {
      return {
        ok: false,
        code: 'PARTICIPANT_CHUNK_CAP_REACHED',
        message: 'Participant reached the maximum chunk cap for this circle.',
      };
    }
    room.minutesChunks.push(chunk);
    this.emitMinutesState(room);
    return { ok: true, chunkCount: room.minutesChunks.length };
  }

  /** Idempotent finalize lock so multiple clients leaving together never trigger duplicate summaries. */
  claimMinutesFinalize(roomId: string):
    | {
        claimed: true;
        chunks: EphemeralMinutesChunk[];
        consentedUserIds: string[];
        subjectCode: string;
        unitId: string;
        topic: string;
        scheduledSessionId: string | null;
        participantCount: number;
      }
    | {
        claimed: false;
        reason: 'room_not_found' | 'already_finalized' | 'in_progress' | 'no_chunks';
      } {
    const room = this.rooms.get(roomId);
    if (!room) return { claimed: false, reason: 'room_not_found' };
    if (room.minutesFinalizeState === 'finalized') {
      return { claimed: false, reason: 'already_finalized' };
    }
    if (room.minutesFinalizeState === 'finalizing') {
      return { claimed: false, reason: 'in_progress' };
    }
    if (room.minutesChunks.length === 0) {
      return { claimed: false, reason: 'no_chunks' };
    }
    room.minutesFinalizeState = 'finalizing';
    return {
      claimed: true,
      chunks: [...room.minutesChunks],
      consentedUserIds: [...room.minutesHistoricalConsentUserIds],
      subjectCode: room.subjectCode,
      unitId: room.unitId,
      topic: room.activePromptText ?? `${room.subjectCode} · Unit ${room.unitId}`,
      scheduledSessionId: room.scheduledSessionId,
      participantCount: Math.max(
        room.minutesHistoricalConsentUserIds.size,
        room.participants.filter((p) => !p.isBot).length,
      ),
    };
  }

  completeMinutesFinalize(roomId: string): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    room.minutesFinalizeState = 'finalized';
    this.purgeMinutesMemory(roomId);
  }

  releaseMinutesFinalizeOnError(roomId: string): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    if (room.minutesFinalizeState === 'finalizing') {
      room.minutesFinalizeState = 'idle';
    }
  }

  purgeMinutesMemory(roomId: string): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    if (room.minutesPurgeTimer) {
      clearTimeout(room.minutesPurgeTimer);
      room.minutesPurgeTimer = null;
    }
    room.minutesChunks.length = 0;
    room.minutesHistoricalConsentUserIds.clear();
    room.minutesConsentedUserIds.clear();
    if (room.minutesStatus === 'active' || room.minutesStatus === 'awaiting_consent') {
      room.minutesStatus = 'stopped';
    }
  }

  buildSnapshot(room: InternalRoom, yourSessionPeerId: string): RoomSnapshot {
    const activeRole = TURN_ORDER[room.activeTurnIndex] ?? 'explainer';
    const activeSpeaker =
      room.participants.find((p) => !p.isBot && p.role === activeRole)?.sessionPeerId ?? null;

    const participants: RoomParticipant[] = room.participants.map((p) => ({
      sessionPeerId: p.sessionPeerId,
      displayName: p.displayName,
      avatar: p.avatar,
      role: p.role,
      isBot: p.isBot,
      connected: p.connected,
      textOnly: p.textOnly,
    }));

    return RoomSnapshotSchema.parse({
      roomId: room.roomId,
      mode: room.mode,
      joinCode: room.joinCode,
      subjectCode: room.subjectCode,
      unitId: room.unitId,
      level: room.level,
      status: room.status,
      endReason: room.endReason,
      currentRound: room.currentRound,
      totalRounds: room.totalRounds,
      activeTurnRole: room.status === 'active' ? activeRole : null,
      activeSpeakerPeerId: room.status === 'active' ? activeSpeaker : null,
      promptId: room.activePromptId,
      promptText: room.activePromptText,
      yourSessionPeerId,
      participants,
      malarIsSummarizer: room.malarIsSummarizer,
      isLastRound: room.status === 'active' && room.currentRound === room.totalRounds,
      timer: room.timerEndsAt ? this.buildTimerSync(room) : null,
      transcript: room.transcript,
      demoNotice:
        this.options.sessionStore.mode === 'mock'
          ? 'Demo response: session state stored in server memory.'
          : null,
    });
  }
}

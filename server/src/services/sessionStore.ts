import crypto from 'node:crypto';
import {
  BADGE_CATALOGUE,
  BadgeAwardPublicSchema,
  type BadgeAwardPublic,
  type BadgeTypeId,
  type ReportReason,
  type SayItAgainResult,
} from '@thunivu/shared';
import { BadgeAwardModel, SayItAgainModel } from '../models/feedback.js';
import { ReportModel, SessionModel } from '../models/session.js';

export interface StoredReport {
  reportId: string;
  roomId: string;
  reporterUserId: string;
  targetUserId: string | null;
  targetSessionPeerId: string;
  reason: ReportReason;
  note: string;
  status: 'open' | 'reviewed';
  createdAt: string;
}

export interface SessionParticipantRecord {
  userId: string;
  sessionPeerId: string;
  displayName: string;
  avatar: string;
  textOnly: boolean;
}

export interface SessionRecordInput {
  roomId: string;
  mode: 'public' | 'private';
  subjectCode: string;
  unitId: string;
  level: 1 | 2 | 3;
  participants: SessionParticipantRecord[];
}

export interface SessionTurnInput {
  roomId: string;
  roundNumber: number;
  sessionPeerId: string;
  userId?: string;
  role: string;
  text: string;
  durationSeconds: number;
  createdAt?: string;
}

export interface StoredSessionRecord extends SessionRecordInput {
  turns: SessionTurnInput[];
  endReason: string | null;
  startedAt: string;
  endedAt: string | null;
}

export interface BadgeAwardInput {
  sessionId: string;
  giverUserId: string;
  recipientUserId: string;
  badgeTypeId: BadgeTypeId;
  topic: string;
  isTwoPersonRoom: boolean;
}

export function toPublicBadgeAward(input: {
  badgeTypeId: string;
  sessionId: string;
  topic: string;
  createdAt: string;
  isTwoPersonRoom: boolean;
}): BadgeAwardPublic {
  const def = BADGE_CATALOGUE.find((b) => b.id === input.badgeTypeId) ?? BADGE_CATALOGUE[0]!;
  // STRICT: never include giverUserId or any giver identifier.
  return BadgeAwardPublicSchema.parse({
    badgeTypeId: def.id,
    label_en: def.label_en,
    label_ta: def.label_ta,
    sessionId: input.sessionId,
    topic: input.topic,
    createdAt: input.createdAt,
    nominalAnonymityNote: input.isTwoPersonRoom
      ? 'From a peer (in a 2-person circle, anonymity is nominal).'
      : null,
  });
}

export interface SessionStore {
  readonly mode: 'live' | 'mock';
  createSession(input: SessionRecordInput): Promise<void>;
  getSession(roomId: string): Promise<StoredSessionRecord | null>;
  listSessionsForUser(userId: string): Promise<StoredSessionRecord[]>;
  appendTurn(input: SessionTurnInput): Promise<void>;
  endSession(roomId: string, endReason: string): Promise<void>;
  saveBadgeAward(input: BadgeAwardInput): Promise<boolean>;
  listPublicBadgesForRecipient(
    recipientUserId: string,
    sessionId?: string,
  ): Promise<BadgeAwardPublic[]>;
  saveSayItAgain(sessionId: string, userId: string, result: SayItAgainResult): Promise<void>;
  listSayItAgain(sessionId: string, userId: string): Promise<SayItAgainResult[]>;
  createReport(input: {
    roomId: string;
    reporterUserId: string;
    targetUserId: string | null;
    targetSessionPeerId: string;
    reason: ReportReason;
    note?: string;
  }): Promise<StoredReport>;
  listReports(): Promise<StoredReport[]>;
  listAllSessionsForAggregate(subjectCode?: string): Promise<StoredSessionRecord[]>;
  listAllBadgeCountsForAggregate(): Promise<Record<string, number>>;
}

export class InMemorySessionStore implements SessionStore {
  readonly mode = 'mock' as const;
  private sessions = new Map<string, StoredSessionRecord>();
  private badgeAwards: (BadgeAwardInput & { createdAt: string })[] = [];
  private sayItAgain = new Map<string, SayItAgainResult[]>();
  private reports: StoredReport[] = [];

  async createSession(input: SessionRecordInput): Promise<void> {
    this.sessions.set(input.roomId, {
      ...input,
      turns: [],
      endReason: null,
      startedAt: new Date().toISOString(),
      endedAt: null,
    });
  }

  async getSession(roomId: string): Promise<StoredSessionRecord | null> {
    return this.sessions.get(roomId) ?? null;
  }

  async listSessionsForUser(userId: string): Promise<StoredSessionRecord[]> {
    const out: StoredSessionRecord[] = [];
    for (const s of this.sessions.values()) {
      if (s.participants.some((p) => p.userId === userId)) {
        out.push(s);
      }
    }
    return out.sort((a, b) => (b.endedAt ?? b.startedAt).localeCompare(a.endedAt ?? a.startedAt));
  }

  async appendTurn(input: SessionTurnInput): Promise<void> {
    const existing = this.sessions.get(input.roomId);
    if (existing) {
      existing.turns.push({ ...input, createdAt: input.createdAt ?? new Date().toISOString() });
    }
  }

  async endSession(roomId: string, endReason: string): Promise<void> {
    const existing = this.sessions.get(roomId);
    if (existing) {
      existing.endReason = endReason;
      existing.endedAt = new Date().toISOString();
    }
  }

  async saveBadgeAward(input: BadgeAwardInput): Promise<boolean> {
    if (input.giverUserId === input.recipientUserId) return false;
    const duplicate = this.badgeAwards.some(
      (b) =>
        b.sessionId === input.sessionId &&
        b.giverUserId === input.giverUserId &&
        b.recipientUserId === input.recipientUserId,
    );
    if (duplicate) return false;
    this.badgeAwards.push({ ...input, createdAt: new Date().toISOString() });
    return true;
  }

  async listPublicBadgesForRecipient(
    recipientUserId: string,
    sessionId?: string,
  ): Promise<BadgeAwardPublic[]> {
    return this.badgeAwards
      .filter(
        (b) =>
          b.recipientUserId === recipientUserId &&
          (sessionId ? b.sessionId === sessionId : true),
      )
      .map((b) =>
        toPublicBadgeAward({
          badgeTypeId: b.badgeTypeId,
          sessionId: b.sessionId,
          topic: b.topic,
          createdAt: b.createdAt,
          isTwoPersonRoom: b.isTwoPersonRoom,
        }),
      );
  }

  async saveSayItAgain(sessionId: string, userId: string, result: SayItAgainResult): Promise<void> {
    const key = `${sessionId}:${userId}`;
    const list = this.sayItAgain.get(key) ?? [];
    list.unshift(result);
    this.sayItAgain.set(key, list);
  }

  async listSayItAgain(sessionId: string, userId: string): Promise<SayItAgainResult[]> {
    return this.sayItAgain.get(`${sessionId}:${userId}`) ?? [];
  }

  async createReport(input: {
    roomId: string;
    reporterUserId: string;
    targetUserId: string | null;
    targetSessionPeerId: string;
    reason: ReportReason;
    note?: string;
  }): Promise<StoredReport> {
    const report: StoredReport = {
      reportId: crypto.randomUUID(),
      roomId: input.roomId,
      reporterUserId: input.reporterUserId,
      targetUserId: input.targetUserId,
      targetSessionPeerId: input.targetSessionPeerId,
      reason: input.reason,
      note: input.note ?? '',
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    this.reports.push(report);
    return report;
  }

  async listReports(): Promise<StoredReport[]> {
    return [...this.reports];
  }

  async listAllSessionsForAggregate(subjectCode?: string): Promise<StoredSessionRecord[]> {
    return [...this.sessions.values()].filter((s) =>
      subjectCode ? s.subjectCode === subjectCode : true,
    );
  }

  async listAllBadgeCountsForAggregate(): Promise<Record<string, number>> {
    const counts: Record<string, number> = {};
    for (const award of this.badgeAwards) {
      counts[award.badgeTypeId] = (counts[award.badgeTypeId] ?? 0) + 1;
    }
    return counts;
  }
}

export class MongoSessionStore implements SessionStore {
  readonly mode = 'live' as const;

  async createSession(input: SessionRecordInput): Promise<void> {
    await SessionModel.updateOne(
      { roomId: input.roomId },
      { $setOnInsert: { ...input, status: 'active', startedAt: new Date() } },
      { upsert: true },
    );
  }

  async getSession(roomId: string): Promise<StoredSessionRecord | null> {
    const doc = await SessionModel.findOne({ roomId }).lean();
    if (!doc) return null;
    return {
      roomId: String(doc.roomId),
      mode: doc.mode as 'public' | 'private',
      subjectCode: String(doc.subjectCode),
      unitId: String(doc.unitId),
      level: doc.level as 1 | 2 | 3,
      endReason: doc.endReason ? String(doc.endReason) : null,
      startedAt: doc.startedAt instanceof Date ? doc.startedAt.toISOString() : new Date().toISOString(),
      endedAt: doc.endedAt instanceof Date ? doc.endedAt.toISOString() : null,
      participants: (doc.participants ?? []).map((p) => ({
        userId: String(p.userId),
        sessionPeerId: String(p.sessionPeerId),
        displayName: String(p.displayName),
        avatar: String(p.avatar),
        textOnly: Boolean(p.textOnly),
      })),
      turns: (doc.turns ?? []).map((t) => ({
        roomId: String(doc.roomId),
        roundNumber: Number(t.roundNumber),
        sessionPeerId: String(t.sessionPeerId),
        userId: t.userId ? String(t.userId) : undefined,
        role: String(t.role),
        text: String(t.text),
        durationSeconds: Number(t.durationSeconds ?? 0),
        createdAt: t.createdAt instanceof Date ? t.createdAt.toISOString() : new Date().toISOString(),
      })),
    };
  }

  async listSessionsForUser(userId: string): Promise<StoredSessionRecord[]> {
    const docs = await SessionModel.find({ 'participants.userId': userId })
      .sort({ endedAt: -1, startedAt: -1 })
      .lean();
    const out: StoredSessionRecord[] = [];
    for (const d of docs) {
      const mapped = await this.getSession(String(d.roomId));
      if (mapped) out.push(mapped);
    }
    return out;
  }

  async appendTurn(input: SessionTurnInput): Promise<void> {
    await SessionModel.updateOne(
      { roomId: input.roomId },
      {
        $push: {
          turns: {
            roundNumber: input.roundNumber,
            sessionPeerId: input.sessionPeerId,
            userId: input.userId,
            role: input.role,
            text: input.text,
            durationSeconds: input.durationSeconds,
            createdAt: new Date(),
          },
        },
      },
    );
  }

  async endSession(roomId: string, endReason: string): Promise<void> {
    await SessionModel.updateOne(
      { roomId },
      { $set: { status: 'ended', endReason, endedAt: new Date() } },
    );
  }

  async saveBadgeAward(input: BadgeAwardInput): Promise<boolean> {
    if (input.giverUserId === input.recipientUserId) return false;
    try {
      await BadgeAwardModel.create(input);
      return true;
    } catch {
      // Unique index violation (duplicate giver -> recipient in same session)
      return false;
    }
  }

  async listPublicBadgesForRecipient(
    recipientUserId: string,
    sessionId?: string,
  ): Promise<BadgeAwardPublic[]> {
    const filter: Record<string, unknown> = { recipientUserId };
    if (sessionId) filter.sessionId = sessionId;
    const docs = await BadgeAwardModel.find(filter).sort({ createdAt: -1 }).lean();
    return docs.map((d) =>
      toPublicBadgeAward({
        badgeTypeId: String(d.badgeTypeId),
        sessionId: String(d.sessionId),
        topic: String(d.topic),
        createdAt: new Date().toISOString(),
        isTwoPersonRoom: Boolean(d.isTwoPersonRoom),
      }),
    );
  }

  async saveSayItAgain(sessionId: string, userId: string, result: SayItAgainResult): Promise<void> {
    await SayItAgainModel.create({ sessionId, userId, resultJson: result });
  }

  async listSayItAgain(sessionId: string, userId: string): Promise<SayItAgainResult[]> {
    const docs = await SayItAgainModel.find({ sessionId, userId }).sort({ createdAt: -1 }).lean();
    return docs.map((d) => d.resultJson as SayItAgainResult);
  }

  async createReport(input: {
    roomId: string;
    reporterUserId: string;
    targetUserId: string | null;
    targetSessionPeerId: string;
    reason: ReportReason;
    note?: string;
  }): Promise<StoredReport> {
    const reportId = crypto.randomUUID();
    await ReportModel.create({
      reportId,
      roomId: input.roomId,
      reporterUserId: input.reporterUserId,
      targetUserId: input.targetUserId,
      targetSessionPeerId: input.targetSessionPeerId,
      reason: input.reason,
      note: input.note ?? '',
      status: 'open',
    });
    return {
      reportId,
      roomId: input.roomId,
      reporterUserId: input.reporterUserId,
      targetUserId: input.targetUserId,
      targetSessionPeerId: input.targetSessionPeerId,
      reason: input.reason,
      note: input.note ?? '',
      status: 'open',
      createdAt: new Date().toISOString(),
    };
  }

  async listReports(): Promise<StoredReport[]> {
    const docs = await ReportModel.find().sort({ createdAt: -1 }).lean();
    return docs.map((d) => ({
      reportId: String(d.reportId),
      roomId: String(d.roomId),
      reporterUserId: String(d.reporterUserId),
      targetUserId: d.targetUserId ? String(d.targetUserId) : null,
      targetSessionPeerId: String(d.targetSessionPeerId),
      reason: d.reason as ReportReason,
      note: String(d.note ?? ''),
      status: d.status as 'open' | 'reviewed',
      createdAt: new Date().toISOString(),
    }));
  }

  async listAllSessionsForAggregate(subjectCode?: string): Promise<StoredSessionRecord[]> {
    const filter: Record<string, unknown> = subjectCode ? { subjectCode } : {};
    const docs = await SessionModel.find(filter).lean();
    return docs.map((doc) => ({
      roomId: String(doc.roomId),
      mode: doc.mode as 'public' | 'private',
      subjectCode: String(doc.subjectCode),
      unitId: String(doc.unitId),
      level: doc.level as 1 | 2 | 3,
      endReason: doc.endReason ? String(doc.endReason) : null,
      startedAt: doc.startedAt instanceof Date ? doc.startedAt.toISOString() : new Date().toISOString(),
      endedAt: doc.endedAt instanceof Date ? doc.endedAt.toISOString() : null,
      participants: (doc.participants ?? []).map((p) => ({
        userId: String(p.userId),
        sessionPeerId: String(p.sessionPeerId),
        displayName: String(p.displayName),
        avatar: String(p.avatar),
        textOnly: Boolean(p.textOnly),
      })),
      turns: (doc.turns ?? []).map((t) => ({
        roomId: String(doc.roomId),
        roundNumber: Number(t.roundNumber),
        sessionPeerId: String(t.sessionPeerId),
        userId: t.userId ? String(t.userId) : undefined,
        role: String(t.role),
        text: String(t.text),
        durationSeconds: Number(t.durationSeconds ?? 0),
        createdAt: t.createdAt instanceof Date ? t.createdAt.toISOString() : new Date().toISOString(),
      })),
    }));
  }

  async listAllBadgeCountsForAggregate(): Promise<Record<string, number>> {
    const rows = await BadgeAwardModel.aggregate<{ _id: string; count: number }>([
      { $group: { _id: '$badgeTypeId', count: { $sum: 1 } } },
    ]);
    const counts: Record<string, number> = {};
    for (const row of rows) {
      counts[row._id] = row.count;
    }
    return counts;
  }
}

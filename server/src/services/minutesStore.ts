import crypto from 'node:crypto';
import {
  FacultyGroupSummaryPublicSchema,
  MINUTES_RETENTION_DAYS,
  MinutesSummaryPublicSchema,
  type FacultyGroupSummaryPublic,
  type MinutesNewWord,
  type MinutesSummaryPublic,
  type MinutesTranscriptReliability,
} from '@thunivu/shared';
import { FacultyGroupSummaryModel, MinutesSummaryModel } from '../models/minutes.js';

export function computeMinutesExpiresAt(nowMs = Date.now()): Date {
  return new Date(nowMs + MINUTES_RETENTION_DAYS * 24 * 60 * 60 * 1000);
}

export interface CreateMinutesSummaryInput {
  sessionId: string;
  ownerUserId: string;
  subjectCode: string;
  unitId: string;
  topic: string;
  scheduledSessionId: string | null;
  topicsDiscussed: string[];
  usefulPhrases: string[];
  newWords: MinutesNewWord[];
  nextPracticeStep: string;
  transcriptReliability: MinutesTranscriptReliability;
  reliabilityNote: string | null;
  isPartial: boolean;
  chunkCount: number;
  mode: 'live' | 'mock';
  demoLabel: string | null;
  createdAt?: string;
  expiresAt?: string;
}

export interface CreateFacultyGroupSummaryInput {
  sessionId: string;
  scheduledSessionId: string;
  subjectCode: string;
  unitId: string;
  topic: string;
  participantCount: number;
  topicsDiscussed: string[];
  commonUsefulPhrases: string[];
  sharedNewWords: MinutesNewWord[];
  suggestedClassNextStep: string;
  transcriptReliability: MinutesTranscriptReliability;
  reliabilityNote: string | null;
  isPartial: boolean;
  mode: 'live' | 'mock';
  demoLabel: string | null;
  createdAt?: string;
  expiresAt?: string;
}

function toPublicSummary(row: {
  id: string;
  sessionId: string;
  subjectCode: string;
  unitId: string;
  topic: string;
  scheduledSessionId?: string | null;
  topicsDiscussed: string[];
  usefulPhrases: string[];
  newWords: MinutesNewWord[];
  nextPracticeStep: string;
  transcriptReliability: MinutesTranscriptReliability;
  reliabilityNote?: string | null;
  isPartial: boolean;
  chunkCount: number;
  mode: 'live' | 'mock';
  demoLabel?: string | null;
  createdAt: Date | string;
  expiresAt: Date | string;
}): MinutesSummaryPublic {
  // STRICT: ownerUserId is stripped; no scores/rankings/streaks exist.
  return MinutesSummaryPublicSchema.parse({
    id: row.id,
    sessionId: row.sessionId,
    subjectCode: row.subjectCode,
    unitId: row.unitId,
    topic: row.topic,
    scheduledSessionId: row.scheduledSessionId ?? null,
    topicsDiscussed: row.topicsDiscussed,
    usefulPhrases: row.usefulPhrases,
    newWords: row.newWords,
    nextPracticeStep: row.nextPracticeStep,
    transcriptReliability: row.transcriptReliability,
    reliabilityNote: row.reliabilityNote ?? null,
    isPartial: Boolean(row.isPartial),
    chunkCount: row.chunkCount,
    mode: row.mode,
    demoLabel: row.demoLabel ?? null,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    expiresAt: row.expiresAt instanceof Date ? row.expiresAt.toISOString() : row.expiresAt,
  });
}

function toPublicFacultyGroupSummary(row: {
  id: string;
  scheduledSessionId: string;
  subjectCode: string;
  unitId: string;
  topic: string;
  participantCount: number;
  topicsDiscussed: string[];
  commonUsefulPhrases: string[];
  sharedNewWords: MinutesNewWord[];
  suggestedClassNextStep: string;
  transcriptReliability: MinutesTranscriptReliability;
  reliabilityNote?: string | null;
  isPartial: boolean;
  mode: 'live' | 'mock';
  demoLabel?: string | null;
  createdAt: Date | string;
  expiresAt: Date | string;
}): FacultyGroupSummaryPublic {
  // STRICT: zero student names, pseudonyms, userIds, scores, or rankings.
  return FacultyGroupSummaryPublicSchema.parse({
    id: row.id,
    scheduledSessionId: row.scheduledSessionId,
    subjectCode: row.subjectCode,
    unitId: row.unitId,
    topic: row.topic,
    participantCount: row.participantCount,
    topicsDiscussed: row.topicsDiscussed,
    commonUsefulPhrases: row.commonUsefulPhrases,
    sharedNewWords: row.sharedNewWords,
    suggestedClassNextStep: row.suggestedClassNextStep,
    transcriptReliability: row.transcriptReliability,
    reliabilityNote: row.reliabilityNote ?? null,
    isPartial: Boolean(row.isPartial),
    mode: row.mode,
    demoLabel: row.demoLabel ?? null,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    expiresAt: row.expiresAt instanceof Date ? row.expiresAt.toISOString() : row.expiresAt,
  });
}

export interface MinutesStore {
  readonly mode: 'live' | 'mock';
  createSummaryForUser(input: CreateMinutesSummaryInput): Promise<MinutesSummaryPublic>;
  getSummaryForUser(id: string, ownerUserId: string): Promise<MinutesSummaryPublic | null>;
  getSummaryBySessionForUser(
    sessionId: string,
    ownerUserId: string,
  ): Promise<MinutesSummaryPublic | null>;
  listSummariesForUser(ownerUserId: string): Promise<MinutesSummaryPublic[]>;
  deleteSummaryForUser(id: string, ownerUserId: string): Promise<boolean>;
  deleteAllForUser(ownerUserId: string): Promise<number>;
  saveFacultyGroupSummary(
    input: CreateFacultyGroupSummaryInput,
  ): Promise<FacultyGroupSummaryPublic>;
  listFacultyGroupSummaries(subjectCode?: string): Promise<FacultyGroupSummaryPublic[]>;
}

interface InternalStoredSummary extends MinutesSummaryPublic {
  ownerUserId: string;
}

interface InternalStoredFacultySummary extends FacultyGroupSummaryPublic {
  sessionId: string;
}

export class InMemoryMinutesStore implements MinutesStore {
  readonly mode = 'mock' as const;
  private summaries = new Map<string, InternalStoredSummary>();
  private facultySummaries = new Map<string, InternalStoredFacultySummary>();

  private isExpired(expiresAtIso: string): boolean {
    return Date.parse(expiresAtIso) <= Date.now();
  }

  async createSummaryForUser(input: CreateMinutesSummaryInput): Promise<MinutesSummaryPublic> {
    // Idempotent per (sessionId, ownerUserId)
    for (const existing of this.summaries.values()) {
      if (
        existing.sessionId === input.sessionId &&
        existing.ownerUserId === input.ownerUserId &&
        !this.isExpired(existing.expiresAt)
      ) {
        return toPublicSummary(existing);
      }
    }

    const createdAt = input.createdAt ?? new Date().toISOString();
    const expiresAt = input.expiresAt ?? computeMinutesExpiresAt(Date.parse(createdAt)).toISOString();
    const id = `min_${crypto.randomUUID()}`;
    const publicRecord = toPublicSummary({
      id,
      sessionId: input.sessionId,
      subjectCode: input.subjectCode,
      unitId: input.unitId,
      topic: input.topic,
      scheduledSessionId: input.scheduledSessionId,
      topicsDiscussed: input.topicsDiscussed,
      usefulPhrases: input.usefulPhrases,
      newWords: input.newWords,
      nextPracticeStep: input.nextPracticeStep,
      transcriptReliability: input.transcriptReliability,
      reliabilityNote: input.reliabilityNote,
      isPartial: input.isPartial,
      chunkCount: input.chunkCount,
      mode: input.mode,
      demoLabel: input.demoLabel,
      createdAt,
      expiresAt,
    });

    this.summaries.set(id, { ...publicRecord, ownerUserId: input.ownerUserId });
    return publicRecord;
  }

  async getSummaryForUser(id: string, ownerUserId: string): Promise<MinutesSummaryPublic | null> {
    const row = this.summaries.get(id);
    if (!row || row.ownerUserId !== ownerUserId) return null;
    if (this.isExpired(row.expiresAt)) {
      this.summaries.delete(id);
      return null;
    }
    return toPublicSummary(row);
  }

  async getSummaryBySessionForUser(
    sessionId: string,
    ownerUserId: string,
  ): Promise<MinutesSummaryPublic | null> {
    for (const row of this.summaries.values()) {
      if (row.sessionId === sessionId && row.ownerUserId === ownerUserId) {
        if (this.isExpired(row.expiresAt)) {
          this.summaries.delete(row.id);
          return null;
        }
        return toPublicSummary(row);
      }
    }
    return null;
  }

  async listSummariesForUser(ownerUserId: string): Promise<MinutesSummaryPublic[]> {
    const out: MinutesSummaryPublic[] = [];
    for (const [id, row] of this.summaries.entries()) {
      if (this.isExpired(row.expiresAt)) {
        this.summaries.delete(id);
        continue;
      }
      if (row.ownerUserId === ownerUserId) {
        out.push(toPublicSummary(row));
      }
    }
    return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async deleteSummaryForUser(id: string, ownerUserId: string): Promise<boolean> {
    const row = this.summaries.get(id);
    if (!row || row.ownerUserId !== ownerUserId) return false;
    this.summaries.delete(id);
    return true;
  }

  async deleteAllForUser(ownerUserId: string): Promise<number> {
    let deleted = 0;
    for (const [id, row] of this.summaries.entries()) {
      if (row.ownerUserId === ownerUserId) {
        this.summaries.delete(id);
        deleted += 1;
      }
    }
    return deleted;
  }

  async saveFacultyGroupSummary(
    input: CreateFacultyGroupSummaryInput,
  ): Promise<FacultyGroupSummaryPublic> {
    const existing = this.facultySummaries.get(input.sessionId);
    if (existing && !this.isExpired(existing.expiresAt)) {
      return toPublicFacultyGroupSummary(existing);
    }

    const createdAt = input.createdAt ?? new Date().toISOString();
    const expiresAt = input.expiresAt ?? computeMinutesExpiresAt(Date.parse(createdAt)).toISOString();
    const id = `fmin_${crypto.randomUUID()}`;
    const publicRecord = toPublicFacultyGroupSummary({
      id,
      scheduledSessionId: input.scheduledSessionId,
      subjectCode: input.subjectCode,
      unitId: input.unitId,
      topic: input.topic,
      participantCount: input.participantCount,
      topicsDiscussed: input.topicsDiscussed,
      commonUsefulPhrases: input.commonUsefulPhrases,
      sharedNewWords: input.sharedNewWords,
      suggestedClassNextStep: input.suggestedClassNextStep,
      transcriptReliability: input.transcriptReliability,
      reliabilityNote: input.reliabilityNote,
      isPartial: input.isPartial,
      mode: input.mode,
      demoLabel: input.demoLabel,
      createdAt,
      expiresAt,
    });

    this.facultySummaries.set(input.sessionId, { ...publicRecord, sessionId: input.sessionId });
    return publicRecord;
  }

  async listFacultyGroupSummaries(subjectCode?: string): Promise<FacultyGroupSummaryPublic[]> {
    const out: FacultyGroupSummaryPublic[] = [];
    for (const [sessionId, row] of this.facultySummaries.entries()) {
      if (this.isExpired(row.expiresAt)) {
        this.facultySummaries.delete(sessionId);
        continue;
      }
      if (subjectCode && row.subjectCode !== subjectCode) continue;
      out.push(toPublicFacultyGroupSummary(row));
    }
    return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}

export class MongoMinutesStore implements MinutesStore {
  readonly mode = 'live' as const;

  async createSummaryForUser(input: CreateMinutesSummaryInput): Promise<MinutesSummaryPublic> {
    const existing = await MinutesSummaryModel.findOne({
      sessionId: input.sessionId,
      ownerUserId: input.ownerUserId,
      expiresAt: { $gt: new Date() },
    }).lean();
    if (existing) {
      return toPublicSummary({
        ...existing,
        newWords: (existing.newWords ?? []).map((w) => ({
          term: w.term,
          tamilHint: w.tamilHint ?? '',
          context: w.context ?? '',
        })),
      });
    }

    const createdAt = input.createdAt ? new Date(input.createdAt) : new Date();
    const expiresAt = input.expiresAt
      ? new Date(input.expiresAt)
      : computeMinutesExpiresAt(createdAt.getTime());
    const id = `min_${crypto.randomUUID()}`;

    const doc = await MinutesSummaryModel.create({
      id,
      sessionId: input.sessionId,
      ownerUserId: input.ownerUserId,
      subjectCode: input.subjectCode,
      unitId: input.unitId,
      topic: input.topic,
      scheduledSessionId: input.scheduledSessionId,
      topicsDiscussed: input.topicsDiscussed,
      usefulPhrases: input.usefulPhrases,
      newWords: input.newWords,
      nextPracticeStep: input.nextPracticeStep,
      transcriptReliability: input.transcriptReliability,
      reliabilityNote: input.reliabilityNote,
      isPartial: input.isPartial,
      chunkCount: input.chunkCount,
      mode: input.mode,
      demoLabel: input.demoLabel,
      createdAt,
      expiresAt,
    });

    return toPublicSummary({
      id: doc.id,
      sessionId: doc.sessionId,
      subjectCode: doc.subjectCode,
      unitId: doc.unitId,
      topic: doc.topic,
      scheduledSessionId: doc.scheduledSessionId ?? null,
      topicsDiscussed: doc.topicsDiscussed,
      usefulPhrases: doc.usefulPhrases,
      newWords: (doc.newWords ?? []).map((w) => ({
        term: w.term,
        tamilHint: w.tamilHint ?? '',
        context: w.context ?? '',
      })),
      nextPracticeStep: doc.nextPracticeStep,
      transcriptReliability: doc.transcriptReliability as MinutesTranscriptReliability,
      reliabilityNote: doc.reliabilityNote ?? null,
      isPartial: Boolean(doc.isPartial),
      chunkCount: doc.chunkCount,
      mode: doc.mode as 'live' | 'mock',
      demoLabel: doc.demoLabel ?? null,
      createdAt: doc.createdAt,
      expiresAt: doc.expiresAt,
    });
  }

  async getSummaryForUser(id: string, ownerUserId: string): Promise<MinutesSummaryPublic | null> {
    const doc = await MinutesSummaryModel.findOne({
      id,
      ownerUserId,
      expiresAt: { $gt: new Date() },
    }).lean();
    if (!doc) return null;
    return toPublicSummary({
      ...doc,
      newWords: (doc.newWords ?? []).map((w) => ({
        term: w.term,
        tamilHint: w.tamilHint ?? '',
        context: w.context ?? '',
      })),
    });
  }

  async getSummaryBySessionForUser(
    sessionId: string,
    ownerUserId: string,
  ): Promise<MinutesSummaryPublic | null> {
    const doc = await MinutesSummaryModel.findOne({
      sessionId,
      ownerUserId,
      expiresAt: { $gt: new Date() },
    }).lean();
    if (!doc) return null;
    return toPublicSummary({
      ...doc,
      newWords: (doc.newWords ?? []).map((w) => ({
        term: w.term,
        tamilHint: w.tamilHint ?? '',
        context: w.context ?? '',
      })),
    });
  }

  async listSummariesForUser(ownerUserId: string): Promise<MinutesSummaryPublic[]> {
    const docs = await MinutesSummaryModel.find({
      ownerUserId,
      expiresAt: { $gt: new Date() },
    })
      .sort({ createdAt: -1 })
      .lean();
    return docs.map((doc) =>
      toPublicSummary({
        ...doc,
        newWords: (doc.newWords ?? []).map((w) => ({
          term: w.term,
          tamilHint: w.tamilHint ?? '',
          context: w.context ?? '',
        })),
      }),
    );
  }

  async deleteSummaryForUser(id: string, ownerUserId: string): Promise<boolean> {
    const res = await MinutesSummaryModel.deleteOne({ id, ownerUserId });
    return res.deletedCount > 0;
  }

  async deleteAllForUser(ownerUserId: string): Promise<number> {
    const res = await MinutesSummaryModel.deleteMany({ ownerUserId });
    return res.deletedCount;
  }

  async saveFacultyGroupSummary(
    input: CreateFacultyGroupSummaryInput,
  ): Promise<FacultyGroupSummaryPublic> {
    const existing = await FacultyGroupSummaryModel.findOne({
      sessionId: input.sessionId,
      expiresAt: { $gt: new Date() },
    }).lean();
    if (existing) {
      return toPublicFacultyGroupSummary({
        id: existing.id,
        scheduledSessionId: existing.scheduledSessionId,
        subjectCode: existing.subjectCode,
        unitId: existing.unitId,
        topic: existing.topic,
        participantCount: existing.participantCount,
        topicsDiscussed: existing.topicsDiscussed,
        commonUsefulPhrases: existing.commonUsefulPhrases,
        sharedNewWords: (existing.sharedNewWords ?? []).map((w) => ({
          term: w.term,
          tamilHint: w.tamilHint ?? '',
          context: w.context ?? '',
        })),
        suggestedClassNextStep: existing.suggestedClassNextStep,
        transcriptReliability: existing.transcriptReliability as MinutesTranscriptReliability,
        reliabilityNote: existing.reliabilityNote ?? null,
        isPartial: Boolean(existing.isPartial),
        mode: existing.mode as 'live' | 'mock',
        demoLabel: existing.demoLabel ?? null,
        createdAt: existing.createdAt,
        expiresAt: existing.expiresAt,
      });
    }

    const createdAt = input.createdAt ? new Date(input.createdAt) : new Date();
    const expiresAt = input.expiresAt
      ? new Date(input.expiresAt)
      : computeMinutesExpiresAt(createdAt.getTime());
    const id = `fmin_${crypto.randomUUID()}`;

    const doc = await FacultyGroupSummaryModel.create({
      id,
      sessionId: input.sessionId,
      scheduledSessionId: input.scheduledSessionId,
      subjectCode: input.subjectCode,
      unitId: input.unitId,
      topic: input.topic,
      participantCount: input.participantCount,
      topicsDiscussed: input.topicsDiscussed,
      commonUsefulPhrases: input.commonUsefulPhrases,
      sharedNewWords: input.sharedNewWords,
      suggestedClassNextStep: input.suggestedClassNextStep,
      transcriptReliability: input.transcriptReliability,
      reliabilityNote: input.reliabilityNote,
      isPartial: input.isPartial,
      mode: input.mode,
      demoLabel: input.demoLabel,
      createdAt,
      expiresAt,
    });

    return toPublicFacultyGroupSummary({
      id: doc.id,
      scheduledSessionId: doc.scheduledSessionId,
      subjectCode: doc.subjectCode,
      unitId: doc.unitId,
      topic: doc.topic,
      participantCount: doc.participantCount,
      topicsDiscussed: doc.topicsDiscussed,
      commonUsefulPhrases: doc.commonUsefulPhrases,
      sharedNewWords: (doc.sharedNewWords ?? []).map((w) => ({
        term: w.term,
        tamilHint: w.tamilHint ?? '',
        context: w.context ?? '',
      })),
      suggestedClassNextStep: doc.suggestedClassNextStep,
      transcriptReliability: doc.transcriptReliability as MinutesTranscriptReliability,
      reliabilityNote: doc.reliabilityNote ?? null,
      isPartial: Boolean(doc.isPartial),
      mode: doc.mode as 'live' | 'mock',
      demoLabel: doc.demoLabel ?? null,
      createdAt: doc.createdAt,
      expiresAt: doc.expiresAt,
    });
  }

  async listFacultyGroupSummaries(subjectCode?: string): Promise<FacultyGroupSummaryPublic[]> {
    const query: Record<string, unknown> = { expiresAt: { $gt: new Date() } };
    if (subjectCode) query.subjectCode = subjectCode;
    const docs = await FacultyGroupSummaryModel.find(query).sort({ createdAt: -1 }).lean();
    return docs.map((doc) =>
      toPublicFacultyGroupSummary({
        id: doc.id,
        scheduledSessionId: doc.scheduledSessionId,
        subjectCode: doc.subjectCode,
        unitId: doc.unitId,
        topic: doc.topic,
        participantCount: doc.participantCount,
        topicsDiscussed: doc.topicsDiscussed,
        commonUsefulPhrases: doc.commonUsefulPhrases,
        sharedNewWords: (doc.sharedNewWords ?? []).map((w) => ({
          term: w.term,
          tamilHint: w.tamilHint ?? '',
          context: w.context ?? '',
        })),
        suggestedClassNextStep: doc.suggestedClassNextStep,
        transcriptReliability: doc.transcriptReliability as MinutesTranscriptReliability,
        reliabilityNote: doc.reliabilityNote ?? null,
        isPartial: Boolean(doc.isPartial),
        mode: doc.mode as 'live' | 'mock',
        demoLabel: doc.demoLabel ?? null,
        createdAt: doc.createdAt,
        expiresAt: doc.expiresAt,
      }),
    );
  }
}

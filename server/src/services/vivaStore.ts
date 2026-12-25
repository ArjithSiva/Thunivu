import type {
  VivaDifficulty,
  VivaMode,
  VivaQuestionView,
  VivaReadinessSummary,
  VivaSession,
  VivaTurn,
} from '@thunivu/shared';
import { VivaSessionModel, VivaTurnModel } from '../models/viva.js';

export interface StoredVivaSession extends VivaSession {
  userId: string;
  askedQuestionIds: string[];
}

export interface CreateVivaSessionInput {
  id: string;
  userId: string;
  subjectCode: string;
  unitId: string;
  topicId: string;
  topicTitle: string;
  difficulty: VivaDifficulty;
  mode: VivaMode;
  questionCount: number;
  confidencePre: number;
  introMessage: string;
  customAbstract?: string | null;
  currentQuestion: VivaQuestionView;
}

export interface VivaStore {
  readonly mode: 'live' | 'mock';
  createSession(input: CreateVivaSessionInput): Promise<StoredVivaSession>;
  getSession(id: string): Promise<StoredVivaSession | null>;
  appendTurn(sessionId: string, turn: VivaTurn): Promise<void>;
  updateCurrentQuestion(
    sessionId: string,
    question: VivaQuestionView | null,
    askedQuestionId?: string,
  ): Promise<void>;
  incrementLastTurnRetry(sessionId: string, questionId: string): Promise<void>;
  completeSession(
    sessionId: string,
    confidencePost: number,
    summary: VivaReadinessSummary,
  ): Promise<StoredVivaSession | null>;
  listSessionsForUser(userId: string): Promise<StoredVivaSession[]>;
  listAllForAggregate(subjectCode?: string): Promise<StoredVivaSession[]>;
  deleteSession(sessionId: string, userId: string): Promise<boolean>;
  deleteAllForUser(userId: string): Promise<void>;
}

export class InMemoryVivaStore implements VivaStore {
  readonly mode = 'mock' as const;
  private readonly sessions = new Map<string, StoredVivaSession>();

  async createSession(input: CreateVivaSessionInput): Promise<StoredVivaSession> {
    const record: StoredVivaSession = {
      id: input.id,
      userId: input.userId,
      subjectCode: input.subjectCode,
      unitId: input.unitId,
      topicId: input.topicId,
      topicTitle: input.topicTitle,
      difficulty: input.difficulty,
      mode: input.mode,
      questionCount: input.questionCount,
      status: 'active',
      confidencePre: input.confidencePre,
      confidencePost: null,
      startedAt: new Date().toISOString(),
      endedAt: null,
      introMessage: input.introMessage,
      customAbstract: input.customAbstract ?? null,
      currentQuestion: input.currentQuestion,
      askedQuestionIds: [input.currentQuestion.questionId],
      turns: [],
      summary: null,
    };
    this.sessions.set(record.id, record);
    return structuredClone(record);
  }

  async getSession(id: string): Promise<StoredVivaSession | null> {
    const found = this.sessions.get(id);
    return found ? structuredClone(found) : null;
  }

  async appendTurn(sessionId: string, turn: VivaTurn): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    session.turns.push(structuredClone(turn));
  }

  async updateCurrentQuestion(
    sessionId: string,
    question: VivaQuestionView | null,
    askedQuestionId?: string,
  ): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    session.currentQuestion = question ? structuredClone(question) : null;
    if (askedQuestionId && !session.askedQuestionIds.includes(askedQuestionId)) {
      session.askedQuestionIds.push(askedQuestionId);
    }
  }

  async incrementLastTurnRetry(sessionId: string, questionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    for (let i = session.turns.length - 1; i >= 0; i -= 1) {
      if (session.turns[i]!.questionId === questionId) {
        session.turns[i]!.retriesCount += 1;
        break;
      }
    }
  }

  async completeSession(
    sessionId: string,
    confidencePost: number,
    summary: VivaReadinessSummary,
  ): Promise<StoredVivaSession | null> {
    const session = this.sessions.get(sessionId);
    if (!session) return null;
    session.status = 'completed';
    session.confidencePost = confidencePost;
    session.endedAt = new Date().toISOString();
    session.currentQuestion = null;
    session.summary = structuredClone(summary);
    return structuredClone(session);
  }

  async listSessionsForUser(userId: string): Promise<StoredVivaSession[]> {
    return [...this.sessions.values()]
      .filter((s) => s.userId === userId)
      .sort((a, b) => (b.endedAt ?? b.startedAt).localeCompare(a.endedAt ?? a.startedAt))
      .map((s) => structuredClone(s));
  }

  async deleteSession(sessionId: string, userId: string): Promise<boolean> {
    const session = this.sessions.get(sessionId);
    if (!session || session.userId !== userId) return false;
    return this.sessions.delete(sessionId);
  }

  async listAllForAggregate(subjectCode?: string): Promise<StoredVivaSession[]> {
    return [...this.sessions.values()]
      .filter((s) => (subjectCode ? s.subjectCode === subjectCode : true))
      .map((s) => structuredClone(s));
  }

  async deleteAllForUser(userId: string): Promise<void> {
    for (const [id, session] of this.sessions.entries()) {
      if (session.userId === userId) this.sessions.delete(id);
    }
  }
}

export class MongoVivaStore implements VivaStore {
  readonly mode = 'live' as const;

  private mapDoc(doc: Record<string, unknown>, turns: VivaTurn[]): StoredVivaSession {
    return {
      id: String(doc.sessionId),
      userId: String(doc.userId),
      subjectCode: String(doc.subjectCode),
      unitId: String(doc.unitId),
      topicId: String(doc.topicId),
      topicTitle: String(doc.topicTitle),
      difficulty: doc.difficulty as VivaDifficulty,
      mode: doc.mode as VivaMode,
      questionCount: Number(doc.questionCount),
      status: doc.status as 'active' | 'completed',
      confidencePre: Number(doc.confidencePre),
      confidencePost: doc.confidencePost == null ? null : Number(doc.confidencePost),
      startedAt: String(doc.startedAt),
      endedAt: doc.endedAt ? String(doc.endedAt) : null,
      introMessage: String(doc.introMessage),
      customAbstract: doc.customAbstract ? String(doc.customAbstract) : null,
      currentQuestion: (doc.currentQuestionJson as VivaQuestionView | null) ?? null,
      askedQuestionIds: Array.isArray(doc.askedQuestionIds)
        ? (doc.askedQuestionIds as string[])
        : [],
      turns,
      summary: (doc.summaryJson as VivaReadinessSummary | null) ?? null,
    };
  }

  async createSession(input: CreateVivaSessionInput): Promise<StoredVivaSession> {
    const startedAt = new Date().toISOString();
    await VivaSessionModel.create({
      sessionId: input.id,
      userId: input.userId,
      subjectCode: input.subjectCode,
      unitId: input.unitId,
      topicId: input.topicId,
      topicTitle: input.topicTitle,
      difficulty: input.difficulty,
      mode: input.mode,
      questionCount: input.questionCount,
      status: 'active',
      confidencePre: input.confidencePre,
      confidencePost: null,
      startedAt,
      endedAt: null,
      introMessage: input.introMessage,
      customAbstract: input.customAbstract ?? null,
      currentQuestionJson: input.currentQuestion,
      askedQuestionIds: [input.currentQuestion.questionId],
      summaryJson: null,
    });
    return {
      id: input.id,
      userId: input.userId,
      subjectCode: input.subjectCode,
      unitId: input.unitId,
      topicId: input.topicId,
      topicTitle: input.topicTitle,
      difficulty: input.difficulty,
      mode: input.mode,
      questionCount: input.questionCount,
      status: 'active',
      confidencePre: input.confidencePre,
      confidencePost: null,
      startedAt,
      endedAt: null,
      introMessage: input.introMessage,
      customAbstract: input.customAbstract ?? null,
      currentQuestion: input.currentQuestion,
      askedQuestionIds: [input.currentQuestion.questionId],
      turns: [],
      summary: null,
    };
  }

  async getSession(id: string): Promise<StoredVivaSession | null> {
    const doc = await VivaSessionModel.findOne({ sessionId: id }).lean();
    if (!doc) return null;
    const turnDocs = await VivaTurnModel.find({ sessionId: id }).sort({ seq: 1 }).lean();
    const turns: VivaTurn[] = turnDocs.map((t) => ({
      seq: t.seq,
      questionNumber: t.questionNumber,
      questionId: t.questionId,
      questionText: t.questionText,
      isFollowup: t.isFollowup,
      followupNumber: t.followupNumber,
      isAiGenerated: t.isAiGenerated,
      sourceLabel: t.sourceLabel,
      referenceKeyPoints: t.referenceKeyPoints ?? [],
      answerTranscript: t.answerTranscript ?? '',
      durationSeconds: t.durationSeconds,
      retriesCount: t.retriesCount ?? 0,
      feedback: (t.feedbackJson as VivaTurn['feedback']) ?? null,
      createdAt: t.createdAtIso,
    }));
    return this.mapDoc(doc as unknown as Record<string, unknown>, turns);
  }

  async appendTurn(sessionId: string, turn: VivaTurn): Promise<void> {
    const session = await VivaSessionModel.findOne({ sessionId }).select('userId').lean();
    if (!session) return;
    await VivaTurnModel.create({
      sessionId,
      userId: session.userId,
      seq: turn.seq,
      questionNumber: turn.questionNumber,
      questionId: turn.questionId,
      questionText: turn.questionText,
      isFollowup: turn.isFollowup,
      followupNumber: turn.followupNumber,
      isAiGenerated: turn.isAiGenerated,
      sourceLabel: turn.sourceLabel,
      referenceKeyPoints: turn.referenceKeyPoints,
      answerTranscript: turn.answerTranscript,
      durationSeconds: turn.durationSeconds,
      retriesCount: turn.retriesCount,
      feedbackJson: turn.feedback,
      createdAtIso: turn.createdAt,
    });
  }

  async updateCurrentQuestion(
    sessionId: string,
    question: VivaQuestionView | null,
    askedQuestionId?: string,
  ): Promise<void> {
    const update: Record<string, unknown> = { currentQuestionJson: question };
    if (askedQuestionId) {
      await VivaSessionModel.updateOne(
        { sessionId },
        { $set: update, $addToSet: { askedQuestionIds: askedQuestionId } },
      );
      return;
    }
    await VivaSessionModel.updateOne({ sessionId }, { $set: update });
  }

  async incrementLastTurnRetry(sessionId: string, questionId: string): Promise<void> {
    const last = await VivaTurnModel.findOne({ sessionId, questionId })
      .sort({ seq: -1 })
      .select('_id')
      .lean();
    if (!last) return;
    await VivaTurnModel.updateOne({ _id: last._id }, { $inc: { retriesCount: 1 } });
  }

  async completeSession(
    sessionId: string,
    confidencePost: number,
    summary: VivaReadinessSummary,
  ): Promise<StoredVivaSession | null> {
    const endedAt = new Date().toISOString();
    await VivaSessionModel.updateOne(
      { sessionId },
      {
        $set: {
          status: 'completed',
          confidencePost,
          endedAt,
          currentQuestionJson: null,
          summaryJson: summary,
        },
      },
    );
    return this.getSession(sessionId);
  }

  async listSessionsForUser(userId: string): Promise<StoredVivaSession[]> {
    const docs = await VivaSessionModel.find({ userId })
      .sort({ endedAt: -1, startedAt: -1 })
      .lean();
    const results: StoredVivaSession[] = [];
    for (const doc of docs) {
      const turnDocs = await VivaTurnModel.find({ sessionId: doc.sessionId })
        .sort({ seq: 1 })
        .lean();
      const turns: VivaTurn[] = turnDocs.map((t) => ({
        seq: t.seq,
        questionNumber: t.questionNumber,
        questionId: t.questionId,
        questionText: t.questionText,
        isFollowup: t.isFollowup,
        followupNumber: t.followupNumber,
        isAiGenerated: t.isAiGenerated,
        sourceLabel: t.sourceLabel,
        referenceKeyPoints: t.referenceKeyPoints ?? [],
        answerTranscript: t.answerTranscript ?? '',
        durationSeconds: t.durationSeconds,
        retriesCount: t.retriesCount ?? 0,
        feedback: (t.feedbackJson as VivaTurn['feedback']) ?? null,
        createdAt: t.createdAtIso,
      }));
      results.push(this.mapDoc(doc as unknown as Record<string, unknown>, turns));
    }
    return results;
  }

  async deleteSession(sessionId: string, userId: string): Promise<boolean> {
    const session = await VivaSessionModel.findOne({ sessionId, userId }).select('_id').lean();
    if (!session) return false;
    await VivaTurnModel.deleteMany({ sessionId, userId });
    await VivaSessionModel.deleteOne({ sessionId, userId });
    return true;
  }

  async listAllForAggregate(subjectCode?: string): Promise<StoredVivaSession[]> {
    const filter: Record<string, unknown> = subjectCode ? { subjectCode } : {};
    const docs = await VivaSessionModel.find(filter).lean();
    return docs.map((doc) =>
      this.mapDoc(doc as unknown as Record<string, unknown>, []),
    );
  }

  async deleteAllForUser(userId: string): Promise<void> {
    await VivaTurnModel.deleteMany({ userId });
    await VivaSessionModel.deleteMany({ userId });
  }
}

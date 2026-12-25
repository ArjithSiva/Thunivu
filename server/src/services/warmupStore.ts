import { WarmupRecordModel } from '../models/phase7.js';

export interface WarmupRecordInput {
  userId: string;
  promptId: string;
  subjectCode: string;
  answerText: string;
  durationSeconds: number;
  clarityScore: number;
  structureScore: number;
}

export interface WarmupStats {
  recentCountThisWeek: number;
  totalCompleted: number;
}

export interface WarmupStore {
  readonly mode: 'live' | 'mock';
  record(input: WarmupRecordInput): Promise<WarmupStats>;
  getStats(userId: string): Promise<WarmupStats>;
  deleteAllForUser(userId: string): Promise<void>;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export class InMemoryWarmupStore implements WarmupStore {
  readonly mode = 'mock' as const;
  private records: (WarmupRecordInput & { completedAt: string })[] = [];

  async record(input: WarmupRecordInput): Promise<WarmupStats> {
    this.records.push({ ...input, completedAt: new Date().toISOString() });
    return this.getStats(input.userId);
  }

  async getStats(userId: string): Promise<WarmupStats> {
    const cutoff = Date.now() - WEEK_MS;
    const mine = this.records.filter((r) => r.userId === userId);
    const recent = mine.filter((r) => Date.parse(r.completedAt) >= cutoff);
    return {
      recentCountThisWeek: recent.length,
      totalCompleted: mine.length,
    };
  }

  async deleteAllForUser(userId: string): Promise<void> {
    this.records = this.records.filter((r) => r.userId !== userId);
  }
}

export class MongoWarmupStore implements WarmupStore {
  readonly mode = 'live' as const;

  async record(input: WarmupRecordInput): Promise<WarmupStats> {
    await WarmupRecordModel.create({
      ...input,
      completedAt: new Date().toISOString(),
    });
    return this.getStats(input.userId);
  }

  async getStats(userId: string): Promise<WarmupStats> {
    const cutoffIso = new Date(Date.now() - WEEK_MS).toISOString();
    const [totalCompleted, recentCountThisWeek] = await Promise.all([
      WarmupRecordModel.countDocuments({ userId }),
      WarmupRecordModel.countDocuments({ userId, completedAt: { $gte: cutoffIso } }),
    ]);
    return { recentCountThisWeek, totalCompleted };
  }

  async deleteAllForUser(userId: string): Promise<void> {
    await WarmupRecordModel.deleteMany({ userId });
  }
}

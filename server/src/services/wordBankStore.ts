import crypto from 'node:crypto';
import type {
  WordBankCreateRequest,
  WordBankItem,
  WordBankSource,
  WordBankUpdateRequest,
} from '@thunivu/shared';
import { WordBankEntryModel } from '../models/phase7.js';

export interface WordBankStore {
  readonly mode: 'live' | 'mock';
  list(userId: string, filter?: { subjectCode?: string; search?: string }): Promise<WordBankItem[]>;
  getById(id: string): Promise<(WordBankItem & { userId: string }) | null>;
  upsert(userId: string, input: WordBankCreateRequest): Promise<WordBankItem>;
  update(id: string, userId: string, input: WordBankUpdateRequest): Promise<WordBankItem | null>;
  remove(id: string, userId: string): Promise<boolean>;
  deleteAllForUser(userId: string): Promise<void>;
}

function normalizeTerm(term: string): string {
  return term.trim().toLowerCase().replace(/\s+/g, ' ');
}

export class InMemoryWordBankStore implements WordBankStore {
  readonly mode = 'mock' as const;
  private entries = new Map<string, WordBankItem & { userId: string }>();

  async list(
    userId: string,
    filter?: { subjectCode?: string; search?: string },
  ): Promise<WordBankItem[]> {
    const search = filter?.search?.trim().toLowerCase();
    return [...this.entries.values()]
      .filter((e) => e.userId === userId)
      .filter((e) => (!filter?.subjectCode ? true : e.subjectCode === filter.subjectCode))
      .filter((e) => {
        if (!search) return true;
        return (
          e.term.toLowerCase().includes(search) ||
          e.definition.toLowerCase().includes(search) ||
          e.tamilHint.toLowerCase().includes(search) ||
          e.exampleSentence.toLowerCase().includes(search)
        );
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map(({ userId: _u, ...rest }) => {
        void _u;
        return structuredClone(rest);
      });
  }

  async getById(id: string): Promise<(WordBankItem & { userId: string }) | null> {
    const found = this.entries.get(id);
    return found ? structuredClone(found) : null;
  }

  async upsert(userId: string, input: WordBankCreateRequest): Promise<WordBankItem> {
    const termNormalized = normalizeTerm(input.term);
    const now = new Date().toISOString();

    for (const existing of this.entries.values()) {
      if (existing.userId === userId && existing.termNormalized === termNormalized) {
        existing.term = input.term.trim();
        existing.subjectCode = input.subjectCode;
        if (input.definition) existing.definition = input.definition;
        if (input.tamilHint) existing.tamilHint = input.tamilHint;
        if (input.exampleSentence) existing.exampleSentence = input.exampleSentence;
        existing.updatedAt = now;
        const { userId: _u, ...rest } = existing;
        void _u;
        return structuredClone(rest);
      }
    }

    const record: WordBankItem & { userId: string } = {
      id: `wb_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
      userId,
      term: input.term.trim(),
      termNormalized,
      subjectCode: input.subjectCode,
      definition: input.definition,
      tamilHint: input.tamilHint,
      exampleSentence: input.exampleSentence,
      source: input.source,
      mastered: false,
      createdAt: now,
      updatedAt: now,
    };
    this.entries.set(record.id, record);
    const { userId: _u, ...rest } = record;
    void _u;
    return structuredClone(rest);
  }

  async update(
    id: string,
    userId: string,
    input: WordBankUpdateRequest,
  ): Promise<WordBankItem | null> {
    const existing = this.entries.get(id);
    if (!existing || existing.userId !== userId) return null;
    if (input.definition !== undefined) existing.definition = input.definition;
    if (input.tamilHint !== undefined) existing.tamilHint = input.tamilHint;
    if (input.exampleSentence !== undefined) existing.exampleSentence = input.exampleSentence;
    if (input.mastered !== undefined) existing.mastered = input.mastered;
    existing.updatedAt = new Date().toISOString();
    const { userId: _u, ...rest } = existing;
    void _u;
    return structuredClone(rest);
  }

  async remove(id: string, userId: string): Promise<boolean> {
    const existing = this.entries.get(id);
    if (!existing || existing.userId !== userId) return false;
    return this.entries.delete(id);
  }

  async deleteAllForUser(userId: string): Promise<void> {
    for (const [id, entry] of this.entries.entries()) {
      if (entry.userId === userId) this.entries.delete(id);
    }
  }
}

export class MongoWordBankStore implements WordBankStore {
  readonly mode = 'live' as const;

  private mapDoc(doc: Record<string, unknown>): WordBankItem & { userId: string } {
    return {
      id: String(doc._id),
      userId: String(doc.userId),
      term: String(doc.term),
      termNormalized: String(doc.termNormalized),
      subjectCode: String(doc.subjectCode),
      definition: String(doc.definition ?? ''),
      tamilHint: String(doc.tamilHint ?? ''),
      exampleSentence: String(doc.exampleSentence ?? ''),
      source: (doc.source as WordBankSource) ?? 'manual',
      mastered: Boolean(doc.mastered),
      createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : new Date().toISOString(),
      updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : new Date().toISOString(),
    };
  }

  async list(
    userId: string,
    filter?: { subjectCode?: string; search?: string },
  ): Promise<WordBankItem[]> {
    const query: Record<string, unknown> = { userId };
    if (filter?.subjectCode) query.subjectCode = filter.subjectCode;
    if (filter?.search?.trim()) {
      const escaped = filter.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      query.$or = [
        { term: regex },
        { definition: regex },
        { tamilHint: regex },
        { exampleSentence: regex },
      ];
    }
    const docs = await WordBankEntryModel.find(query).sort({ updatedAt: -1 }).lean();
    return docs.map((d) => {
      const { userId: _u, ...rest } = this.mapDoc(d as unknown as Record<string, unknown>);
      void _u;
      return rest;
    });
  }

  async getById(id: string): Promise<(WordBankItem & { userId: string }) | null> {
    try {
      const doc = await WordBankEntryModel.findById(id).lean();
      return doc ? this.mapDoc(doc as unknown as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }

  async upsert(userId: string, input: WordBankCreateRequest): Promise<WordBankItem> {
    const termNormalized = normalizeTerm(input.term);
    const doc = await WordBankEntryModel.findOneAndUpdate(
      { userId, termNormalized },
      {
        $set: {
          term: input.term.trim(),
          subjectCode: input.subjectCode,
          ...(input.definition ? { definition: input.definition } : {}),
          ...(input.tamilHint ? { tamilHint: input.tamilHint } : {}),
          ...(input.exampleSentence ? { exampleSentence: input.exampleSentence } : {}),
        },
        $setOnInsert: {
          userId,
          termNormalized,
          source: input.source,
          mastered: false,
        },
      },
      { upsert: true, new: true },
    ).lean();
    const { userId: _u, ...rest } = this.mapDoc(doc as unknown as Record<string, unknown>);
    void _u;
    return rest;
  }

  async update(
    id: string,
    userId: string,
    input: WordBankUpdateRequest,
  ): Promise<WordBankItem | null> {
    try {
      const updates: Record<string, unknown> = {};
      if (input.definition !== undefined) updates.definition = input.definition;
      if (input.tamilHint !== undefined) updates.tamilHint = input.tamilHint;
      if (input.exampleSentence !== undefined) updates.exampleSentence = input.exampleSentence;
      if (input.mastered !== undefined) updates.mastered = input.mastered;
      const doc = await WordBankEntryModel.findOneAndUpdate(
        { _id: id, userId },
        { $set: updates },
        { new: true },
      ).lean();
      if (!doc) return null;
      const { userId: _u, ...rest } = this.mapDoc(doc as unknown as Record<string, unknown>);
      void _u;
      return rest;
    } catch {
      return null;
    }
  }

  async remove(id: string, userId: string): Promise<boolean> {
    try {
      const res = await WordBankEntryModel.deleteOne({ _id: id, userId });
      return res.deletedCount > 0;
    } catch {
      return false;
    }
  }

  async deleteAllForUser(userId: string): Promise<void> {
    await WordBankEntryModel.deleteMany({ userId });
  }
}

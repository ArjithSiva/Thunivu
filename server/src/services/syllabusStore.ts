import crypto from 'node:crypto';
import {
  ROLE_CARDS,
  SEEDED_PROMPTS,
  SEEDED_SUBJECTS,
  SEEDED_VIVA_QUESTIONS,
  type FacultyPromptCreate,
  type FacultyVivaQuestionCreate,
  type PromptLevel,
  type RoleCard,
  type ScheduledSession,
  type ScheduleSessionCreate,
  type SpeakingPrompt,
  type Subject,
  type SyllabusCsvRow,
  type SyllabusResponse,
  type VivaQuestion,
} from '@thunivu/shared';
import { PromptModel, SubjectModel } from '../models/syllabus.js';

export interface SyllabusFilter {
  subjectCode?: string;
  unitId?: string;
  level?: PromptLevel;
  regulation?: 'R2021' | 'R2025';
}

export interface SyllabusStore {
  readonly mode: 'live' | 'mock';
  getSyllabus(filter?: SyllabusFilter): Promise<SyllabusResponse>;
  addPrompt(input: FacultyPromptCreate): Promise<SpeakingPrompt>;
  addVivaQuestion(input: FacultyVivaQuestionCreate): Promise<VivaQuestion>;
  listVivaQuestions(filter?: SyllabusFilter): Promise<VivaQuestion[]>;
  importCsvTopic(row: SyllabusCsvRow): Promise<{ subjectCode: string; unitId: string; topicTitle: string }>;
  addScheduledSession(input: ScheduleSessionCreate): Promise<ScheduledSession>;
  deleteScheduledSession(id: string): Promise<boolean>;
}

const LEVEL_LABELS: Record<PromptLevel, SpeakingPrompt['levelLabel']> = {
  1: 'Define & example',
  2: 'Compare & contrast',
  3: 'Apply to a mini problem',
};

function applyFilter(
  subjects: readonly Subject[],
  prompts: readonly SpeakingPrompt[],
  vivaQuestions: readonly VivaQuestion[],
  filter: SyllabusFilter = {},
) {
  const filteredSubjects = subjects.filter((s) => {
    if (filter.subjectCode && s.code !== filter.subjectCode) return false;
    if (filter.regulation) {
      const reg =
        s.regulationCode ?? (s.regulation.includes('R2025') ? 'R2025' : 'R2021');
      if (reg !== filter.regulation) return false;
    }
    return true;
  });

  const allowedSubjectCodes = new Set(filteredSubjects.map((s) => s.code));

  const filteredPrompts = prompts.filter((p) => {
    if (filter.regulation && !allowedSubjectCodes.has(p.subjectCode)) return false;
    if (filter.subjectCode && p.subjectCode !== filter.subjectCode) return false;
    if (filter.unitId && p.unitId !== filter.unitId) return false;
    if (filter.level && p.level !== filter.level) return false;
    return true;
  });

  const filteredViva = vivaQuestions.filter((q) => {
    if (filter.regulation && !allowedSubjectCodes.has(q.subjectCode)) return false;
    if (filter.subjectCode && q.subjectCode !== filter.subjectCode) return false;
    if (filter.unitId && q.unitId !== filter.unitId) return false;
    if (filter.level && q.level !== filter.level) return false;
    return true;
  });

  return {
    subjects: filteredSubjects,
    prompts: filteredPrompts,
    vivaQuestions: filteredViva,
  };
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export class InMemorySyllabusStore implements SyllabusStore {
  readonly mode = 'mock' as const;
  private subjects: Subject[] = structuredClone([...SEEDED_SUBJECTS]) as Subject[];
  private prompts: SpeakingPrompt[] = structuredClone([...SEEDED_PROMPTS]) as SpeakingPrompt[];
  private vivaQuestions: VivaQuestion[] = structuredClone([...SEEDED_VIVA_QUESTIONS]) as VivaQuestion[];
  private scheduledSessions: ScheduledSession[] = [];

  async getSyllabus(filter: SyllabusFilter = {}): Promise<SyllabusResponse> {
    const filtered = applyFilter(this.subjects, this.prompts, this.vivaQuestions, filter);
    return {
      ...filtered,
      roleCards: [...ROLE_CARDS] as RoleCard[],
      scheduledSessions: [...this.scheduledSessions].sort((a, b) =>
        a.startsAt.localeCompare(b.startsAt),
      ),
      demoNotice:
        'Demo response: syllabus served from seeded placeholders (pending faculty review).',
    };
  }

  async addPrompt(input: FacultyPromptCreate): Promise<SpeakingPrompt> {
    const prompt: SpeakingPrompt = {
      id: `fp-${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`,
      subjectCode: input.subjectCode,
      unitId: input.unitId,
      topicId: input.topicId,
      level: input.level,
      levelLabel: LEVEL_LABELS[input.level],
      promptText: input.promptText,
      durationSeconds: input.durationSeconds,
      referenceKeyPoints: input.referenceKeyPoints,
      source: 'faculty_bank',
      needsFacultyReview: !input.clearReviewFlag,
    };
    this.prompts.unshift(prompt);
    if (input.clearReviewFlag) {
      const subject = this.subjects.find((s) => s.code === input.subjectCode);
      if (subject) subject.needsFacultyReview = false;
    }
    return prompt;
  }

  async addVivaQuestion(input: FacultyVivaQuestionCreate): Promise<VivaQuestion> {
    const q: VivaQuestion = {
      id: `fv-${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`,
      subjectCode: input.subjectCode,
      unitId: input.unitId,
      topicId: input.topicId,
      level: input.level,
      questionText: input.questionText,
      referenceKeyPoints: input.referenceKeyPoints,
      source: 'faculty_bank',
      needsFacultyReview: !input.clearReviewFlag,
    };
    this.vivaQuestions.unshift(q);
    return q;
  }

  async listVivaQuestions(filter: SyllabusFilter = {}): Promise<VivaQuestion[]> {
    return applyFilter(this.subjects, this.prompts, this.vivaQuestions, filter).vivaQuestions;
  }

  async importCsvTopic(row: SyllabusCsvRow) {
    const subject = this.subjects.find((s) => s.code === row.subjectCode);
    const unitId = `${row.subjectCode.toLowerCase()}-u${row.unitNumber}`;
    const topicId = `${unitId}-${slugify(row.topicTitle)}`;
    const glossary = (row.glossaryTerms ?? '')
      .split(/[;|]/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((term) => ({
        term,
        definition: `Key syllabus term for ${row.topicTitle}.`,
        needsReview: false,
      }));

    if (subject) {
      let unit = subject.units.find((u) => u.unitNumber === row.unitNumber);
      if (!unit) {
        unit = {
          id: unitId,
          subjectCode: row.subjectCode,
          unitNumber: row.unitNumber,
          title: row.unitTitle,
          topics: [],
          needsFacultyReview: false,
        };
        subject.units.push(unit);
      }
      if (!unit.topics.some((t) => t.id === topicId)) {
        unit.topics.push({
          id: topicId,
          unitId: unit.id,
          subjectCode: row.subjectCode,
          title: row.topicTitle,
          summary: row.topicSummary || `Faculty-imported topic under ${row.unitTitle}.`,
          glossary,
          needsFacultyReview: false,
        });
      }
    }

    return { subjectCode: row.subjectCode, unitId, topicTitle: row.topicTitle };
  }

  async addScheduledSession(input: ScheduleSessionCreate): Promise<ScheduledSession> {
    const session: ScheduledSession = {
      id: `sched-${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`,
      ...input,
    };
    this.scheduledSessions.push(session);
    return session;
  }

  async deleteScheduledSession(id: string): Promise<boolean> {
    const idx = this.scheduledSessions.findIndex((s) => s.id === id);
    if (idx === -1) return false;
    this.scheduledSessions.splice(idx, 1);
    return true;
  }
}

export class MongoSyllabusStore implements SyllabusStore {
  readonly mode = 'live' as const;
  private extraVivaQuestions: VivaQuestion[] = [];
  private scheduledSessions: ScheduledSession[] = [];

  async getSyllabus(filter: SyllabusFilter = {}): Promise<SyllabusResponse> {
    const subjectDocs = await SubjectModel.find().lean();
    const promptDocs = await PromptModel.find().lean();

    const subjects =
      subjectDocs.length > 0
        ? (subjectDocs as unknown as Subject[])
        : [...SEEDED_SUBJECTS];
    const prompts =
      promptDocs.length > 0
        ? (promptDocs as unknown as SpeakingPrompt[])
        : [...SEEDED_PROMPTS];

    const filtered = applyFilter(
      subjects,
      prompts,
      [...this.extraVivaQuestions, ...SEEDED_VIVA_QUESTIONS],
      filter,
    );
    return {
      ...filtered,
      roleCards: [...ROLE_CARDS] as RoleCard[],
      scheduledSessions: [...this.scheduledSessions].sort((a, b) =>
        a.startsAt.localeCompare(b.startsAt),
      ),
      demoNotice:
        subjectDocs.length === 0
          ? 'Demo response: database has no seeded subjects yet — run the seed script.'
          : null,
    };
  }

  async addPrompt(input: FacultyPromptCreate): Promise<SpeakingPrompt> {
    const id = `fp-${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
    const prompt: SpeakingPrompt = {
      id,
      subjectCode: input.subjectCode,
      unitId: input.unitId,
      topicId: input.topicId,
      level: input.level,
      levelLabel: LEVEL_LABELS[input.level],
      promptText: input.promptText,
      durationSeconds: input.durationSeconds,
      referenceKeyPoints: input.referenceKeyPoints,
      source: 'faculty_bank',
      needsFacultyReview: !input.clearReviewFlag,
    };
    await PromptModel.create(prompt);
    if (input.clearReviewFlag) {
      await SubjectModel.updateOne(
        { code: input.subjectCode },
        { $set: { needsFacultyReview: false } },
      );
    }
    return prompt;
  }

  async addVivaQuestion(input: FacultyVivaQuestionCreate): Promise<VivaQuestion> {
    const q: VivaQuestion = {
      id: `fv-${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`,
      subjectCode: input.subjectCode,
      unitId: input.unitId,
      topicId: input.topicId,
      level: input.level,
      questionText: input.questionText,
      referenceKeyPoints: input.referenceKeyPoints,
      source: 'faculty_bank',
      needsFacultyReview: !input.clearReviewFlag,
    };
    this.extraVivaQuestions.unshift(q);
    return q;
  }

  async listVivaQuestions(filter: SyllabusFilter = {}): Promise<VivaQuestion[]> {
    return applyFilter(
      [],
      [],
      [...this.extraVivaQuestions, ...SEEDED_VIVA_QUESTIONS],
      filter,
    ).vivaQuestions;
  }

  async importCsvTopic(row: SyllabusCsvRow) {
    const unitId = `${row.subjectCode.toLowerCase()}-u${row.unitNumber}`;
    return { subjectCode: row.subjectCode, unitId, topicTitle: row.topicTitle };
  }

  async addScheduledSession(input: ScheduleSessionCreate): Promise<ScheduledSession> {
    const session: ScheduledSession = {
      id: `sched-${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`,
      ...input,
    };
    this.scheduledSessions.push(session);
    return session;
  }

  async deleteScheduledSession(id: string): Promise<boolean> {
    const idx = this.scheduledSessions.findIndex((s) => s.id === id);
    if (idx === -1) return false;
    this.scheduledSessions.splice(idx, 1);
    return true;
  }
}

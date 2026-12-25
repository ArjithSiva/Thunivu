/**
 * Single editable source of truth for course codes and placeholder subject titles.
 * Placeholder titles follow Anna University Regulation 2021 and MUST be verified by faculty.
 */
export interface CourseDefinition {
  code: string;
  name: string;
  shortName: string;
  regulationCode: 'R2021' | 'R2025';
  needsFacultyVerification: boolean;
  verificationNote?: string;
}

export const COURSES: readonly CourseDefinition[] = [
  {
    code: 'PH3151',
    name: 'Engineering Physics',
    shortName: 'Engg. Physics',
    regulationCode: 'R2021',
    needsFacultyVerification: true,
    verificationNote: 'Placeholder Anna University R2021 title — verify with faculty.',
  },
  {
    code: 'GE3151',
    name: 'Problem Solving and Python Programming',
    shortName: 'Python Programming',
    regulationCode: 'R2021',
    needsFacultyVerification: true,
    verificationNote: 'Placeholder Anna University R2021 title — verify with faculty.',
  },
  {
    code: 'EE3251',
    name: 'Electric Circuit Analysis',
    shortName: 'Circuit Analysis',
    regulationCode: 'R2021',
    needsFacultyVerification: true,
    verificationNote: 'Placeholder Anna University R2021 title — verify with faculty.',
  },
  {
    code: 'CS3151',
    name: 'Programming in C',
    shortName: 'Prog. in C',
    regulationCode: 'R2021',
    needsFacultyVerification: true,
    verificationNote:
      'Placeholder title — verify code CS3151 specifically against CS3251 (Programming in C) with faculty.',
  },
  {
    code: 'PH2511',
    name: 'Applied Physics for Engineers (R2025 placeholder)',
    shortName: 'Applied Physics',
    regulationCode: 'R2025',
    needsFacultyVerification: true,
    verificationNote: 'Starter Anna University R2025 placeholder — verify course code and units with faculty.',
  },
  {
    code: 'GE2511',
    name: 'Computational Thinking & Python (R2025 placeholder)',
    shortName: 'Comp. Thinking',
    regulationCode: 'R2025',
    needsFacultyVerification: true,
    verificationNote: 'Starter Anna University R2025 placeholder — verify course code and units with faculty.',
  },
] as const;

export const COURSE_CODES = COURSES.map((course) => course.code) as [string, ...string[]];

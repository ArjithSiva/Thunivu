import type { CircleRole } from './socketEvents.js';

export interface BadgeDefinition {
  id: string;
  label_en: string;
  /** Draft Tamil label — review with a native speaker before demo/pilot. */
  label_ta: string;
  description: string;
  role_hint: CircleRole | 'any';
  needsNativeReview: boolean;
}

export const BADGE_CATALOGUE: readonly BadgeDefinition[] = [
  {
    id: 'clear-explainer',
    label_en: 'Clear Explainer',
    label_ta: 'தெளிவான விளக்குநர்',
    description: 'The explanation was easy to follow.',
    role_hint: 'explainer',
    needsNativeReview: true,
  },
  {
    id: 'great-questioner',
    label_en: 'Great Questioner',
    label_ta: 'சிறந்த கேள்வியாளர்',
    description: 'Asked a "why" or "what if" question that made everyone think.',
    role_hint: 'questioner',
    needsNativeReview: true,
  },
  {
    id: 'sharp-summarizer',
    label_en: 'Sharp Summarizer',
    label_ta: 'கூர்மையான சுருக்குநர்',
    description: 'Short, accurate wrap-up of the key points.',
    role_hint: 'summarizer',
    needsNativeReview: true,
  },
  {
    id: 'great-example',
    label_en: 'Great Example',
    label_ta: 'சிறந்த எடுத்துக்காட்டு',
    description: 'Used a practical, real-world example.',
    role_hint: 'explainer',
    needsNativeReview: true,
  },
  {
    id: 'terminology-pro',
    label_en: 'Terminology Pro',
    label_ta: 'கலைச்சொல் வல்லுநர்',
    description: 'Used technical vocabulary correctly.',
    role_hint: 'any',
    needsNativeReview: true,
  },
  {
    id: 'good-listener',
    label_en: 'Good Listener',
    label_ta: 'நல்ல கேட்போர்',
    description: 'Built on what others said.',
    role_hint: 'any',
    needsNativeReview: true,
  },
  {
    id: 'brave-attempt',
    label_en: 'Brave Attempt',
    label_ta: 'துணிச்சலான முயற்சி',
    description: 'Kept going despite struggling, including after using the Thought Scaffolder.',
    role_hint: 'any',
    needsNativeReview: true,
  },
] as const;

export const BADGE_IDS = BADGE_CATALOGUE.map((badge) => badge.id) as [string, ...string[]];

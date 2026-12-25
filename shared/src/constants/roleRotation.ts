import type { CircleRole } from './socketEvents.js';

export interface RoleAssignment {
  participantId: string;
  role: CircleRole;
}

/**
 * Computes round role assignments so that rounds === groupSize and every participant
 * takes the Explainer role exactly once.
 * - 2 participants: Explainer + Questioner (Malar bot acts as Summarizer)
 * - 3 participants: Explainer + Questioner + Summarizer
 * - 4 participants: Explainer + Questioner + Summarizer + Participant
 */
export function assignRolesForRound(
  participantIds: readonly string[],
  roundIndex: number,
): RoleAssignment[] {
  const count = participantIds.length;
  if (count < 2) {
    throw new Error('A speaking circle requires at least 2 participants.');
  }

  const normalizedRound = ((roundIndex % count) + count) % count;

  return participantIds.map((participantId, idx) => {
    const slot = (idx - normalizedRound + count) % count;
    let role: CircleRole;
    if (slot === 0) {
      role = 'explainer';
    } else if (slot === 1) {
      role = 'questioner';
    } else if (slot === 2) {
      role = 'summarizer';
    } else {
      role = 'participant';
    }
    return { participantId, role };
  });
}

export function getTotalRoundsForGroup(participantCount: number): number {
  if (participantCount < 2) return 0;
  return participantCount;
}

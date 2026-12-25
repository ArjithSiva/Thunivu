import { describe, expect, it } from 'vitest';
import type { TranscriptEntry } from '@thunivu/shared';
import { mergeTranscriptEntry } from './speech.js';

describe('mergeTranscriptEntry', () => {
  it('replaces an interim caption in place when turnId matches without duplicates', () => {
    const initial: TranscriptEntry[] = [
      {
        id: '1',
        turnId: 'turn-abc',
        isInterim: true,
        roundNumber: 1,
        sessionPeerId: 'peer_1',
        speakerName: 'CircuitTiger',
        role: 'explainer',
        text: 'Ohm law voltage is...',
        isBot: false,
        createdAt: 1000,
      },
    ];

    const finalized: TranscriptEntry = {
      id: '2',
      turnId: 'turn-abc',
      isInterim: false,
      roundNumber: 1,
      sessionPeerId: 'peer_1',
      speakerName: 'CircuitTiger',
      role: 'explainer',
      text: "Ohm's law states that voltage is directly proportional to current.",
      isBot: false,
      createdAt: 1500,
    };

    const merged = mergeTranscriptEntry(initial, finalized);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.isInterim).toBe(false);
    expect(merged[0]?.text).toBe(finalized.text);
  });
});

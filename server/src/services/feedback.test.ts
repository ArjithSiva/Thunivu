import { describe, expect, it } from 'vitest';
import {
  compareBeforeAfter,
  evaluateTurnRuleBased,
} from './feedback.js';

describe('Feedback engine (rule-based)', () => {
  it('scores Explainer turns using glossary terms, connectors, and closing markers', () => {
    const result = evaluateTurnRuleBased({
      turnIndex: 0,
      roundNumber: 1,
      role: 'explainer',
      text: "First, Ohm's law connects voltage, current, and resistance. For example, a resistor protects an LED because it limits current. In summary, voltage is proportional to current.",
      glossaryTerms: ['voltage', 'current', 'resistance'],
    });

    expect(result.glossaryTermsHit).toEqual(['voltage', 'current', 'resistance']);
    expect(result.hasClosingMarker).toBe(true);
    expect(result.clarityScore).toBeGreaterThanOrEqual(4);
    expect(result.structureScore).toBeGreaterThanOrEqual(4);
  });

  it('evaluates Questioner turns on question quality instead of length penalty', () => {
    const goodQ = evaluateTurnRuleBased({
      turnIndex: 1,
      roundNumber: 1,
      role: 'questioner',
      text: 'What happens if we double the resistance?',
      glossaryTerms: ['resistance'],
    });
    expect(goodQ.clarityScore).toBeNull();
    expect(goodQ.questionQualityLabel).toBe('open_deep');
  });

  it('computes improvement deltas for Say it again before/after comparison', () => {
    const before = evaluateTurnRuleBased({
      turnIndex: 0,
      roundNumber: 1,
      role: 'explainer',
      text: 'This thing controls stuff in a circuit.',
      glossaryTerms: ['voltage', 'current', 'resistance'],
    });
    const after = evaluateTurnRuleBased({
      turnIndex: 0,
      roundNumber: 1,
      role: 'explainer',
      text: 'First, a resistor provides resistance to limit current when voltage is applied. In summary, it protects components.',
      glossaryTerms: ['voltage', 'current', 'resistance'],
    });

    const diff = compareBeforeAfter(before, after);
    expect(diff.clarityDelta).toBeGreaterThan(0);
    expect(diff.structureDelta).toBeGreaterThan(0);
    expect(diff.newGlossaryTerms).toEqual(['voltage', 'current', 'resistance']);
  });
});

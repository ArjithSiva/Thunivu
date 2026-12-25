import { describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../config/env.js';
import { buildScaffoldPrompt, createScaffolderService } from './scaffolder.js';

describe('Scaffolder service', () => {
  const baseEnv = parseEnv({
    NODE_ENV: 'test',
    GEMINI_MODEL: 'gemini-3.8-flash',
    GEMINI_FALLBACK_MODEL: 'gemini-3.5-flash-lite',
  });

  it('passes Tamil text verbatim and frames it as untrusted data', () => {
    const prompt = buildScaffoldPrompt(
      {
        tamilText: 'மின்னழுத்தம் அதிகமானால் மின்னோட்டம் கூடும்',
        subjectCode: 'EE3251',
        topicTitle: "Ohm's Law",
      },
      ['voltage', 'current'],
    );
    expect(prompt).toContain('மின்னழுத்தம் அதிகமானால் மின்னோட்டம் கூடும்');
    expect(prompt).toContain('UNTRUSTED DATA');
  });

  it('returns seeded-glossary Demo response when GEMINI_API_KEY is missing', async () => {
    const service = createScaffolderService(baseEnv);
    const res = await service.generateScaffold({
      tamilText: 'மின்தடை பற்றி சொல்லணும்',
      subjectCode: 'EE3251',
    });
    expect(res.mode).toBe('mock');
    expect(res.demoLabel).toBe('Demo response');
    expect(res.outline.length).toBeGreaterThanOrEqual(3);
    expect(res.key_terms).toContain('voltage');
    expect(res.tamil_gloss.length).toBeGreaterThan(0);
  });

  it('retries with GEMINI_FALLBACK_MODEL when primary returns malformed JSON', async () => {
    const caller = vi
      .fn<(model: string, prompt: string) => Promise<string>>()
      .mockResolvedValueOnce('NOT VALID JSON')
      .mockResolvedValueOnce(
        JSON.stringify({
          outline: ['Intro point', 'Main relation', 'Example'],
          key_terms: ['voltage', 'current', 'resistance'],
          sentence_starters: ['First,', 'Next,', 'Finally,'],
          tamil_gloss: 'முக்கிய கருத்து இதுதான்.',
        }),
      );

    const service = createScaffolderService(baseEnv, { customCaller: caller });
    const res = await service.generateScaffold({
      tamilText: 'ஓம் விதி',
      subjectCode: 'EE3251',
    });

    expect(caller).toHaveBeenCalledTimes(2);
    expect(caller.mock.calls[0]?.[0]).toBe('gemini-3.8-flash');
    expect(caller.mock.calls[1]?.[0]).toBe('gemini-3.5-flash-lite');
    expect(res.mode).toBe('live');
    expect(res.modelUsed).toBe('gemini-3.5-flash-lite');
  });

  it('falls back to labelled mock when both primary and fallback fail zod validation', async () => {
    const caller = vi
      .fn<(model: string, prompt: string) => Promise<string>>()
      .mockResolvedValue(JSON.stringify({ outline: ['only one'] }));

    const service = createScaffolderService(baseEnv, { customCaller: caller });
    const res = await service.generateScaffold({
      tamilText: 'ஓம் விதி',
      subjectCode: 'EE3251',
    });

    expect(caller).toHaveBeenCalledTimes(2);
    expect(res.mode).toBe('mock');
    expect(res.demoLabel).toBe('Demo response');
  });
});

import { describe, expect, it } from 'vitest';
import { parseEnv } from './env.js';

describe('parseEnv', () => {
  it('succeeds when all optional keys are omitted or blank', () => {
    const parsed = parseEnv({
      NODE_ENV: 'test',
      PORT: '5000',
      CLIENT_URL: 'http://localhost:5173',
      MONGODB_URI: '',
      GEMINI_API_KEY: '',
      GROQ_API_KEY: '',
    });

    expect(parsed.NODE_ENV).toBe('test');
    expect(parsed.PORT).toBe(5000);
    expect(parsed.MONGO_DB_NAME).toBe('thunivu');
    expect(parsed.MONGODB_URI).toBeUndefined();
    expect(parsed.GEMINI_API_KEY).toBeUndefined();
    expect(parsed.GROQ_API_KEY).toBeUndefined();
  });

  it('rejects invalid CLIENT_URL without leaking values', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'test',
        CLIENT_URL: 'not-a-url',
      }),
    ).toThrow(/CLIENT_URL/);
  });
});

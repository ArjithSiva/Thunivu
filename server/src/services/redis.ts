import type { AppEnv } from '../config/env.js';

export interface RedisAdapter {
  readonly mode: 'live' | 'mock';
  incrWithExpiry(key: string, windowSeconds: number): Promise<number>;
  getJson<T>(key: string): Promise<T | null>;
  setJson(key: string, value: unknown, ttlSeconds?: number): Promise<void>;
  del(key: string): Promise<void>;
}

interface MemoryEntry {
  value: string;
  expiresAt: number | null;
}

export class InMemoryRedisAdapter implements RedisAdapter {
  readonly mode = 'mock' as const;
  private store = new Map<string, MemoryEntry>();

  private read(key: string): MemoryEntry | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return null;
    }
    return entry;
  }

  async incrWithExpiry(key: string, windowSeconds: number): Promise<number> {
    const existing = this.read(key);
    if (!existing) {
      this.store.set(key, {
        value: '1',
        expiresAt: Date.now() + windowSeconds * 1000,
      });
      return 1;
    }
    const next = Number(existing.value || '0') + 1;
    existing.value = String(next);
    return next;
  }

  async getJson<T>(key: string): Promise<T | null> {
    const existing = this.read(key);
    if (!existing) return null;
    try {
      return JSON.parse(existing.value) as T;
    } catch {
      return null;
    }
  }

  async setJson(key: string, value: unknown, ttlSeconds?: number): Promise<void> {
    this.store.set(key, {
      value: JSON.stringify(value),
      expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : null,
    });
  }

  async del(key: string): Promise<void> {
    this.store.delete(key);
  }
}

export class UpstashRedisAdapter implements RedisAdapter {
  readonly mode = 'live' as const;

  constructor(
    private readonly restUrl: string,
    private readonly restToken: string,
  ) {}

  private async command(args: (string | number)[]): Promise<unknown> {
    const response = await fetch(`${this.restUrl}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.restToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(args),
    });
    if (!response.ok) {
      throw new Error(`Upstash Redis request failed (${response.status})`);
    }
    const json = (await response.json()) as { result?: unknown };
    return json.result;
  }

  async incrWithExpiry(key: string, windowSeconds: number): Promise<number> {
    const count = Number(await this.command(['INCR', key]));
    if (count === 1) {
      await this.command(['EXPIRE', key, windowSeconds]);
    }
    return count;
  }

  async getJson<T>(key: string): Promise<T | null> {
    const raw = await this.command(['GET', key]);
    if (typeof raw !== 'string') return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async setJson(key: string, value: unknown, ttlSeconds?: number): Promise<void> {
    const serialized = JSON.stringify(value);
    if (ttlSeconds) {
      await this.command(['SET', key, serialized, 'EX', ttlSeconds]);
    } else {
      await this.command(['SET', key, serialized]);
    }
  }

  async del(key: string): Promise<void> {
    await this.command(['DEL', key]);
  }
}

export function createRedisAdapter(appEnv: AppEnv): RedisAdapter {
  if (appEnv.UPSTASH_REDIS_REST_URL && appEnv.UPSTASH_REDIS_REST_TOKEN) {
    return new UpstashRedisAdapter(appEnv.UPSTASH_REDIS_REST_URL, appEnv.UPSTASH_REDIS_REST_TOKEN);
  }
  return new InMemoryRedisAdapter();
}

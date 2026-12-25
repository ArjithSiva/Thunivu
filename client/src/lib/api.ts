import { CsrfTokenResponseSchema, type ApiError } from '@thunivu/shared';

function readCookie(name: string): string | null {
  const prefix = `${name}=`;
  const parts = document.cookie.split('; ');
  for (const part of parts) {
    if (part.startsWith(prefix)) {
      return decodeURIComponent(part.slice(prefix.length));
    }
  }
  return null;
}

export class ApiRequestError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function ensureCsrfToken(): Promise<string> {
  const existing = readCookie('thunivu_csrf');
  if (existing) return existing;

  const response = await fetch('/api/auth/csrf', { credentials: 'include' });
  const json: unknown = await response.json();
  const parsed = CsrfTokenResponseSchema.parse(json);
  return parsed.csrfToken;
}

export async function apiRequest<T>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'; body?: unknown } = {},
): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {};

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (method !== 'GET') {
    headers['x-csrf-token'] = await ensureCsrfToken();
  }

  const response = await fetch(path, {
    method,
    headers,
    credentials: 'include',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const json: unknown = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errPayload = json as Partial<ApiError>;
    throw new ApiRequestError(
      response.status,
      errPayload.error?.code ?? 'REQUEST_FAILED',
      errPayload.error?.message ?? 'Something went wrong. Please try again.',
    );
  }

  return json as T;
}

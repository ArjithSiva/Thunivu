import { useCallback, useEffect, useState } from 'react';
import { COURSES, HealthResponseSchema, type HealthResponse, type ServiceHealth } from '@thunivu/shared';
import { Button } from '../components/ui/Button.js';

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: HealthResponse };

function StatusPill({ service }: { service: ServiceHealth }) {
  if (service.status === 'ok') {
    return (
      <span className="inline-flex min-h-7 items-center rounded-full bg-teal px-3 text-xs font-semibold text-on-teal">
        Live
      </span>
    );
  }
  if (service.status === 'mock') {
    return (
      <span className="inline-flex min-h-7 items-center rounded-full bg-amber px-3 text-xs font-semibold text-on-amber">
        {service.demoLabel ?? 'Demo response'}
      </span>
    );
  }
  return (
    <span className="inline-flex min-h-7 items-center rounded-full bg-brick px-3 text-xs font-semibold text-on-brick">
      Unavailable
    </span>
  );
}

export function StatusPage() {
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  const loadHealth = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const response = await fetch('/api/health', { credentials: 'include' });
      const json: unknown = await response.json();
      const parsed = HealthResponseSchema.safeParse(json);
      if (!parsed.success) {
        setState({
          status: 'error',
          message: 'Received an unexpected response format from the server health endpoint.',
        });
        return;
      }
      setState({ status: 'ready', data: parsed.data });
    } catch {
      setState({
        status: 'error',
        message: 'Could not reach the Thunivu server. Make sure the server is running on port 5000.',
      });
    }
  }, []);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <section aria-labelledby="health-heading">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 id="health-heading" className="text-2xl font-bold text-teal-deep">
              Service status
            </h1>
            <p className="text-sm text-ink-muted">
              Live check of backend adapters and mock/demo fallbacks.
            </p>
          </div>
          <Button onClick={() => void loadHealth()}>Check again</Button>
        </div>

        {state.status === 'loading' && (
          <div className="rounded-2xl border border-line bg-surface p-6 text-sm text-ink-muted" role="status">
            Checking server and adapter status…
          </div>
        )}

        {state.status === 'error' && (
          <div className="rounded-2xl border border-brick/40 bg-surface p-6" role="alert">
            <p className="mb-2 font-semibold text-brick">Server check failed</p>
            <p className="mb-4 text-sm text-ink-muted">{state.message}</p>
            <Button variant="danger" onClick={() => void loadHealth()}>
              Retry connection
            </Button>
          </div>
        )}

        {state.status === 'ready' && state.data.services.length > 0 && (
          <div className="space-y-4">
            {state.data.demoNotice && (
              <div className="rounded-xl border border-amber/60 bg-amber-soft px-4 py-3 text-xs text-ink">
                <strong className="font-semibold">Demo mode active:</strong>{' '}
                {state.data.demoNotice.replace(/^Demo response:\s*/i, '')}
              </div>
            )}

            <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
              {state.data.services.map((service) => (
                <li
                  key={service.name}
                  className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink">{service.label}</span>
                      {service.optional && (
                        <span className="text-xs text-ink-muted">(optional)</span>
                      )}
                    </div>
                    <p className="text-xs text-ink-muted">{service.message}</p>
                  </div>
                  <div className="shrink-0">
                    <StatusPill service={service} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section aria-labelledby="courses-heading">
        <h2 id="courses-heading" className="mb-3 text-xl font-bold text-teal-deep">
          Seeded courses (pending faculty check)
        </h2>
        <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
          {COURSES.map((course) => (
            <li key={course.code} className="px-4 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold text-teal-deep">{course.code}</span>
                <span className="text-sm text-ink">{course.name}</span>
              </div>
              {course.verificationNote && (
                <p className="mt-1 text-xs text-ink-muted">{course.verificationNote}</p>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

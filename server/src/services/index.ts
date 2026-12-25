import { HealthResponseSchema, type HealthResponse } from '@thunivu/shared';
import type { AppEnv } from '../config/env.js';
import { createServiceAdapters } from './adapters.js';

export function createServiceRegistry(appEnv: AppEnv) {
  const adapters = createServiceAdapters(appEnv);

  return {
    adapters,
    async getHealth(): Promise<HealthResponse> {
      const services = await Promise.all(adapters.map((adapter) => adapter.checkHealth()));
      const hasUnavailable = services.some((service) => service.status === 'unavailable');
      const hasMockServices = services.some((service) => service.mode === 'mock');

      const payload: HealthResponse = {
        status: hasUnavailable ? 'degraded' : 'ok',
        app: 'thunivu-server',
        phase: 0,
        timestamp: new Date().toISOString(),
        environment: appEnv.NODE_ENV,
        hasMockServices,
        demoNotice: hasMockServices
          ? 'Demo response: one or more services are running with mock adapters because optional keys are not configured.'
          : null,
        services,
      };

      return HealthResponseSchema.parse(payload);
    },
  };
}

export type ServiceRegistry = ReturnType<typeof createServiceRegistry>;

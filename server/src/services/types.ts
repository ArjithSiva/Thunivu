import type { ServiceHealth, ServiceName } from '@thunivu/shared';

export interface ServiceAdapter {
  readonly name: ServiceName;
  readonly label: string;
  readonly optional: boolean;
  isConfigured(): boolean;
  checkHealth(): Promise<ServiceHealth>;
}

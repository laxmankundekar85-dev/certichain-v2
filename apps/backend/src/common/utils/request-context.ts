import { AsyncLocalStorage } from 'async_hooks';

export interface RequestContextData {
  correlationId: string;
  ipAddress?: string;
}

export const requestContextStorage = new AsyncLocalStorage<RequestContextData>();

export function getRequestContext(): RequestContextData | undefined {
  return requestContextStorage.getStore();
}


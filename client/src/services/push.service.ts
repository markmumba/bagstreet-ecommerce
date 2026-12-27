import { apiClient } from './api';

export const pushService = {
  getKey: async () => (await apiClient.get<{ public_key: string | null }>('/api/push/key')).public_key,
  subscribe: (subscription: PushSubscriptionJSON) => apiClient.post<null>('/api/push/subscriptions', subscription),
  unsubscribe: (endpoint: string) => apiClient.delete<null>('/api/push/subscriptions', { endpoint }),
  isActive: async (endpoint: string) =>
    (await apiClient.post<{ active: boolean }>('/api/push/subscriptions/check', { endpoint })).active,
  /** False when this address no longer works. */
  test: async (endpoint: string) => (await apiClient.post<{ sent: boolean }>('/api/push/test', { endpoint })).sent,
};

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isPushOn, sendTestPush, turnPushOff, turnPushOn } from '@/lib/push';
import { pushService } from '@/services/push.service';

const pushKeys = {
  all: ['push'] as const,
  key: () => [...pushKeys.all, 'key'] as const,
  device: () => [...pushKeys.all, 'device'] as const,
};

/** The server's public key; null when push is not set up there. */
export function usePushKey() {
  return useQuery({ queryKey: pushKeys.key(), queryFn: pushService.getKey, staleTime: Infinity });
}

export function useIsPushOn() {
  return useQuery({ queryKey: pushKeys.device(), queryFn: isPushOn });
}

export function useSetPush(publicKey: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (on: boolean) => (on ? turnPushOn(publicKey) : turnPushOff()),
    onSettled: () => queryClient.invalidateQueries({ queryKey: pushKeys.device() }),
  });
}

export function useSendTestPush(publicKey: string) {
  return useMutation({ mutationFn: () => sendTestPush(publicKey) });
}

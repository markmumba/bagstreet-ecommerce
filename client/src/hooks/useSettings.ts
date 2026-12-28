import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { settingsService, type OrderHandoverUpdate, type StorefrontHeroUpdate } from '@/services/settings.service';

export const settingsKeys = {
  all: ['settings'] as const,
  orderHandover: () => [...settingsKeys.all, 'order-handover'] as const,
  storefrontHero: () => [...settingsKeys.all, 'storefront-hero'] as const,
};

export function useOrderHandoverSettings() {
  return useQuery({
    queryKey: settingsKeys.orderHandover(),
    queryFn: async () => settingsService.getOrderHandover(),
  });
}

export function useUpdateOrderHandoverSettings() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: OrderHandoverUpdate) => settingsService.updateOrderHandover(data),
    // Stays pending until the new setting is loaded, so the switch doesn't flick back.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: settingsKeys.orderHandover() }),
  });
}

export function useStorefrontHeroSettings() {
  return useQuery({
    queryKey: settingsKeys.storefrontHero(),
    queryFn: async () => settingsService.getStorefrontHero(),
  });
}

export function useUpdateStorefrontHero() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: StorefrontHeroUpdate) => settingsService.updateStorefrontHero(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: settingsKeys.storefrontHero() });
    },
  });
}

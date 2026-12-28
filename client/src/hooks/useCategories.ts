import { queryOptions, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { categoriesService, type CategoryListParams } from '@/services/categories.service';
import type { CategoryRequest } from 'shared';
import { ADMIN_STALE_MS } from '@/lib/query-client';

// Invalidate categoryKeys.all after a change: the list, the tree (product form dropdowns) and
// the option list are separate caches.
export const categoryKeys = {
  all: ['categories'] as const,
  lists: () => [...categoryKeys.all, 'list'] as const,
  list: (params?: CategoryListParams) => [...categoryKeys.lists(), params] as const,
  details: () => [...categoryKeys.all, 'detail'] as const,
  detail: (id: string) => [...categoryKeys.details(), id] as const,
  tree: () => [...categoryKeys.all, 'tree'] as const,
};

/** One page of categories with the total — use on the categories admin page */
export function useCategories(params?: CategoryListParams) {
  return useQuery({
    queryKey: categoryKeys.list(params),
    queryFn: () => categoriesService.getAll(params),
    staleTime: ADMIN_STALE_MS,
  });
}

/** Simple array — use in dropdowns/selects (fetches up to 200) */
export function useCategoryOptions() {
  return useQuery(categoryOptionsQuery);
}

export const categoryOptionsQuery = queryOptions({
  queryKey: categoryKeys.list({ limit: 200 }),
  queryFn: async () => (await categoriesService.getAll({ limit: 200 })).items,
  staleTime: ADMIN_STALE_MS,
});

/** Category tree — use for hierarchical selects/filters */
export function useCategoryTree() {
  return useQuery({
    queryKey: categoryKeys.tree(),
    queryFn: () => categoriesService.getTree(),
    staleTime: ADMIN_STALE_MS,
  });
}

export function useCategory(id: string) {
  return useQuery({
    queryKey: categoryKeys.detail(id),
    queryFn: () => categoriesService.getById(id),
    enabled: !!id,
    staleTime: ADMIN_STALE_MS,
  });
}

export function useCreateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CategoryRequest) => categoriesService.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: categoryKeys.all });
    },
  });
}

export function useUpdateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<CategoryRequest> }) =>
      categoriesService.update(id, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: categoryKeys.detail(variables.id) });
      queryClient.invalidateQueries({ queryKey: categoryKeys.all });
    },
  });
}

export function useDeleteCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => categoriesService.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: categoryKeys.all });
    },
  });
}

export function useImportCategoriesCsv() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => categoriesService.importCsv(file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: categoryKeys.all });
    },
  });
}

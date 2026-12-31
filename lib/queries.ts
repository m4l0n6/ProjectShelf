import { useEffect } from 'react';
import { QueryClient, useQuery, useQueryClient } from '@tanstack/react-query';
import type { WxtStorageItem } from 'wxt/utils/storage';

// Data is local, so reads and writes must work offline.
export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: { queries: { networkMode: 'always' }, mutations: { networkMode: 'always' } },
  });

/** Reads a storage item and stays in sync with writes from the background or other windows. */
export function useStorageItem<T>(item: WxtStorageItem<T, Record<string, unknown>>) {
  const client = useQueryClient();
  useEffect(
    () => item.watch((value) => client.setQueryData([item.key], value ?? item.fallback)),
    [client, item],
  );
  return useQuery({
    queryKey: [item.key],
    queryFn: () => item.getValue(),
    staleTime: Infinity,
  }).data;
}

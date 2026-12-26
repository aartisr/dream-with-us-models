/**
 * TanStack Query options and shared QueryClient for aero bundle & .vsp3 OpenVSP models.
 */

import { QueryClient, queryOptions } from '@tanstack/react-query';
import rawBundle from '../data/aero_bundle.json';
import { type AeroBundle, validateAeroBundle } from '../types/aero';
import type { ParsedVsp3Model } from '../types/vsp3';
import { parseVsp3Xml } from '../utils/vsp3Parser';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: Infinity,
      gcTime: 1000 * 60 * 30,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function aeroBundleQueryOptions() {
  return queryOptions<AeroBundle>({
    queryKey: ['aero-bundle'],
    queryFn: async () => validateAeroBundle(rawBundle),
    initialData: () => validateAeroBundle(rawBundle),
  });
}

export function vsp3ModelQueryOptions(prefix: string) {
  const safePrefix = prefix.trim();
  const fileName = safePrefix.endsWith('.vsp3') ? safePrefix : `${safePrefix}.vsp3`;

  return queryOptions<ParsedVsp3Model>({
    queryKey: ['vsp3-model', fileName],
    enabled: safePrefix.length > 0,
    queryFn: async ({ signal }) => {
      const response = await fetch(`/models/${encodeURIComponent(fileName)}`, { signal });
      if (!response.ok) {
        throw new Error(`Failed to load /models/${fileName} (HTTP ${response.status}).`);
      }
      const xmlText = await response.text();
      return parseVsp3Xml(xmlText, fileName);
    },
  });
}

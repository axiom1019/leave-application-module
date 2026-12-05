/*
 * TanStack Query hook for the health check. Pages call hooks like this one instead of calling
 * fetch themselves; the hook handles loading, errors and caching.
 */
import { useQuery } from '@tanstack/react-query';
import { getHealth } from './health.api';

export function useHealth() {
  return useQuery({ queryKey: ['health'], queryFn: getHealth });
}

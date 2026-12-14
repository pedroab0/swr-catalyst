import type { Cache, Key } from "swr";
import { unstable_serialize } from "swr";

import type { SWRKey } from "@/types";

/**
 * Type-safe wrapper around SWR's cache.get() that handles structured SWRKey objects.
 *
 * SWR stores entries in its cache Map keyed by the string produced by `unstable_serialize()`.
 * This wrapper serializes structured `SWRKey` objects before querying `cache.get()` so lookups
 * match real SWR cache entries.
 *
 * @template TData - The type of the `data` property on the SWR key
 *
 * @param cache - The cache object from useSWRConfig()
 * @param key - The structured SWR cache key (must have `id` and `data` properties), or `null`
 *
 * @returns The SWR cache state entry (`{ data, error, isValidating, isLoading }`) if found,
 *   or `undefined` if the key is `null` or no entry exists in cache
 *
 * @example
 * // Get cached todos state
 * const { cache } = useSWRConfig();
 * const entry = swrGetCache(cache, { id: 'todos', data: '/api/todos' });
 * if (entry?.data) {
 *   console.log('Cache hit:', entry.data);
 * }
 *
 * @example
 * // Check cache before mutation
 * const currentData = swrGetCache(cache, key)?.data;
 * const optimisticData = [...(currentData ?? []), newItem];
 * await swrMutate(mutate, key, optimisticData, false);
 *
 * @example
 * // Get grouped cache entry
 * const userEntry = swrGetCache(cache, {
 *   id: 'user-profile',
 *   group: 'user-data',
 *   data: '/api/user'
 * });
 *
 * @remarks
 * - Serializes object keys with SWR's `unstable_serialize()` before calling `cache.get()`
 * - Returns `undefined` for null keys (safe guard)
 * - Returns the full SWR cache state object; access `.data` for the cached payload
 * - Used internally by mutation hooks for optimistic updates
 */
export function swrGetCache<TData = unknown>(cache: Cache, key: SWRKey<TData>) {
  if (!key) {
    return;
  }

  return cache.get(unstable_serialize(key as Key));
}

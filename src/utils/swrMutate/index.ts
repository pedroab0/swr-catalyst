import type { MutatorOptions, ScopedMutator } from "swr";

import type { SWRKey } from "@/types";

import { isRevalidateOnly } from "../isRevalidateOnly";

/**
 * Type-safe wrapper around SWR's mutate function that handles structured SWRKey objects.
 *
 * This wrapper function bridges the gap between SWR's TypeScript definitions and runtime behavior.
 * While SWR's types expect string keys, the runtime actually supports object keys through internal
 * serialization. This function provides a type-safe interface for mutating cache with object keys.
 *
 * @template TData - The type of data in the cache key
 *
 * @param mutate - The mutate function from useSWRConfig()
 * @param key - The structured SWR cache key (must have `id` and `data` properties)
 * @param data - Optional new data to update the cache with
 * @param options - Optional boolean (`shouldRevalidate`) or SWR `MutatorOptions` object (default: `true`)
 *
 * @returns Promise that resolves when the mutation is complete, including the refetch when only
 *   revalidating
 *
 * @example
 * // Revalidate a specific cache key
 * const { mutate } = useSWRConfig();
 * await swrMutate(mutate, { id: 'todos', data: '/api/todos' });
 *
 * @example
 * // Update cache without revalidation (optimistic update)
 * await swrMutate(mutate, key, newTodosList, false);
 *
 * @example
 * // Update with revalidation
 * await swrMutate(mutate, key, updatedData, true);
 *
 * @example
 * // Grouped cache mutation
 * await swrMutate(
 *   mutate,
 *   { id: 'user-posts', group: 'user-data', data: '/api/posts' }
 * );
 *
 * @remarks
 * - This function uses a type assertion because SWR's TypeScript definitions are restrictive
 * - SWR's runtime handles object keys via `unstable_serialize()` internally
 * - When `data` is provided and `shouldRevalidate` is false, performs optimistic update
 * - When `data` is undefined (or not provided), refetches and keeps the current data on screen meanwhile
 * - When `data` is undefined and revalidation is disabled, clears the cache entry
 * - This is an internal utility used by all mutation hooks
 * - The revalidation behavior depends on SWR's configuration (dedupingInterval, etc.)
 */
export function swrMutate<TData = unknown>(
  mutate: ScopedMutator,
  key: SWRKey<TData>,
  data?: unknown,
  options?: boolean | MutatorOptions
): Promise<unknown> {
  if (!key) {
    return Promise.resolve(undefined);
  }

  const cacheKey = key as unknown as Parameters<ScopedMutator>[0];

  return isRevalidateOnly(data, options)
    ? mutate(cacheKey)
    : mutate(cacheKey, data, options);
}

import type { Arguments, MutatorOptions, ScopedMutator } from "swr";
import { mutate } from "swr";

import { MutationError } from "@/errors";

import { extractSWRKey } from "../extractSWRKey";
import { isRevalidateOnly } from "../isRevalidateOnly";

/**
 * Mutates all SWR cache entries that match one or more resource IDs.
 *
 * This function updates or revalidates cache entries based on the `id` field in structured
 * SWR keys. It's useful for updating related data when a resource changes, or for
 * invalidating multiple caches at once.
 *
 * @template T - The type of data to update the cache with
 *
 * @param ids - A single ID string or an array of ID strings to match in SWR keys
 * @param newData - Optional new data to update matching caches with.
 *   If omitted, caches are refetched and keep their current data on screen meanwhile
 * @param options - Optional SWR mutator options:
 *   - `revalidate`: Whether to trigger revalidation (default: true if no newData, false otherwise).
 *     Without `newData`, `false` clears the matching caches
 *   - `populateCache`: Whether to update the cache with returned data
 *   - `rollbackOnError`: Whether to rollback on error
 *   - `optimisticData`: Data to use for optimistic UI updates
 * @param scopedMutate - Optional scoped `mutate` function from `useSWRConfig()` for custom
 *   `<SWRConfig provider={...}>` caches (defaults to SWR's global `mutate`)
 *
 * @returns Promise that resolves when all matching caches are updated, including the refetch of
 *   mounted keys when only revalidating
 * @throws {MutationError} Throws if the cache mutation fails, with context about the operation
 *
 * @example
 * // Update all caches with id "user"
 * await mutateById("user", { name: "Pedro Barbosa", age: 30 });
 *
 * @example
 * // Revalidate multiple related caches without updating data
 * await mutateById(["todos", "user", "settings"]);
 *
 * @example
 * // Update with custom revalidation options
 * await mutateById("todos", newTodosList, {
 *   revalidate: false, // Don't fetch from server
 *   populateCache: true
 * });
 *
 * @example
 * // Clear all user-related caches
 * await mutateById(["user", "user-profile", "user-settings"], undefined, {
 *   revalidate: false
 * });
 *
 * @remarks
 * - Uses `extractSWRKey` to parse serialized cache keys
 * - Only matches keys with a structured format (containing an `id` field)
 * - If `newData` is provided, default revalidation is disabled (set explicitly if needed)
 * - If `newData` is omitted, caches are revalidated from the server by default
 *   and the other `options` are ignored. A failed refetch keeps the current data
 * - Pass several IDs in one call to refetch them in parallel; awaited calls run one after another
 */
export async function mutateById<T = unknown>(
  ids: string | string[],
  newData?: T,
  options?: MutatorOptions,
  scopedMutate: ScopedMutator = mutate
): Promise<void> {
  const idList = typeof ids === "string" ? [ids] : ids;
  const hasNewData = newData !== undefined;

  try {
    const matches = (cacheKey: Arguments) => {
      const extractedKey = extractSWRKey(cacheKey);
      return extractedKey ? idList.includes(extractedKey.id) : false;
    };

    if (isRevalidateOnly(newData, options)) {
      await scopedMutate(matches);
      return;
    }

    await scopedMutate(matches, hasNewData ? () => newData : undefined, {
      ...options,
      revalidate: options?.revalidate ?? false,
    });
  } catch (error) {
    throw new MutationError(
      `Failed to mutate cache by ID(s): ${idList.join(", ")}. ${
        error instanceof Error ? error.message : String(error)
      }`,
      {
        data: newData,
        key: null,
        operation: "update",
        timestamp: Date.now(),
      },
      error
    );
  }
}

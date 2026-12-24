/* eslint-disable @typescript-eslint/no-explicit-any */

import type { MutateCacheData, MutateCacheOptions } from "../../types";

import { mutateMatching } from "../mutateMatching";

/**
 * Revalidates, clears or updates all SWR cache entries that belong to one or more groups.
 *
 * This function finds cache entries by the `group` field of structured SWR keys. It's useful
 * for refreshing different requests that depend on the same data, such as a list and its
 * counter, with a single call.
 *
 * Same signature as SWR's `mutate`, except that passing `undefined` as `data` never clears the cache.
 *
 * @template TData - The type of the cached data
 * @template TResult - The type of the value to write (defaults to `TData`)
 *
 * @param groups - A single group or a list of groups. A key matches if any of its groups is listed
 * @param data - Optional new data for the matched entries:
 *   - Omitted or `undefined`: the data is kept, and the entries are refetched
 *   - A value: written to every matched entry
 *   - A promise: awaited once, and its result written to every matched entry
 *   - A function: run once per matched entry, with its current data and its key
 * @param options - Optional SWR mutator options, plus:
 *   - `clear`: Whether to clear the cached data first (default: false)
 *   - `mutate`: Scoped `mutate` from `useSWRConfig()` for custom `<SWRConfig provider>` caches
 *   - `revalidate`: Whether to refetch mounted entries (default: true)
 *
 * @returns Promise that resolves when the data is written, or, without `data`, when the
 *   refetch of the mounted entries ends. A failed refetch still resolves, with the error in `useSWR`
 * @throws The original error, untouched, if the `data` promise or function fails.
 *   Set `throwOnError: false` to resolve instead
 *
 * @example
 * // Refetch everything in a group
 * await mutateByGroup('billing');
 *
 * @example
 * // One request, optimistic update on entries of different shapes, rollback on failure
 * await mutateByGroup('members', api.addMember(member), {
 *   optimisticData: (_, shown, key) =>
 *     shown && (key.id === 'members' ? [...shown, member] : { total: shown.total + 1 }),
 *   populateCache: false
 * });
 *
 * @remarks
 * - Only matches keys in the `SWRKey` format; other keys are ignored
 * - Only reaches entries of a mounted `useSWR`, or one mounted before, since SWR stores
 *   the original key only then. Pages of `useSWRInfinite` may be written, but its
 *   list is not updated
 * - In development, warns when the same value is written to more than one entry
 */
// biome-ignore lint/suspicious/noExplicitAny: same default as SWR's mutate.
export function mutateByGroup<TData = any, TResult = TData>(
  groups: string | readonly string[],
  data?: MutateCacheData<TData, TResult>,
  options?: MutateCacheOptions<TData, TResult>
): Promise<void> {
  const groupList = [groups].flat();

  return mutateMatching(
    (key) =>
      [key.group ?? []].flat().some((group) => groupList.includes(group)),
    data,
    options
  );
}

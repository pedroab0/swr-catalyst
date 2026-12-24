/* eslint-disable @typescript-eslint/no-explicit-any */

import type {
  CacheTarget,
  MutateCacheData,
  MutateCacheOptions,
  TypedTarget,
} from "../../types";

import { matchesTarget } from "../matchesTarget";
import { mutateMatching } from "../mutateMatching";

/**
 * Revalidates, clears or updates all SWR cache entries that match one or more targets.
 *
 * This function finds cache entries by the `id` field of structured SWR keys, optionally
 * narrowed by `params`. It's useful for refreshing data from a distant part of the app
 * after a change, without knowing the exact key.
 *
 * Same signature as SWR's `mutate`, except that passing `undefined` as `data` never clears the cache.
 *
 * @template TData - The type of the cached data
 * @template TResult - The type of the value to write (defaults to `TData`)
 *
 * @param targets - An `id`, an `{ id, params }` object with partial `params`, a full key,
 *   or a list of them. A string matches every entry with that `id`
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
 * // Refetch every entry of an id, keeping the current data on screen
 * await mutateById('members');
 *
 * @example
 * // Refetch several ids at once
 * await mutateById(['members', 'invoices']);
 *
 * @example
 * // Update only invoice 2, with one request to the API
 * await mutateById({ id: 'invoice', params: { invoiceId: 2 } }, api.payInvoice(2));
 *
 * @example
 * // Clear and refetch, showing the loading state
 * await mutateById('members', undefined, { clear: true });
 *
 * @remarks
 * - Only matches keys in the `SWRKey` format; other keys are ignored
 * - Only reaches entries of a mounted `useSWR`, or one mounted before, since SWR stores
 *   the original key only then. Pages of `useSWRInfinite` may be written, but its
 *   list is not updated
 * - In development, warns when the same value is written to more than one entry
 */
// biome-ignore lint/suspicious/noExplicitAny: same default as SWR's mutate.
export function mutateById<TData = any, TResult = TData>(
  targets: TypedTarget<TData> | null | readonly (CacheTarget | null)[],
  data?: MutateCacheData<TData, TResult>,
  options?: MutateCacheOptions<TData, TResult>
): Promise<void> {
  const targetList = [targets].flat();

  return mutateMatching(
    (key) =>
      targetList.some(
        (target) => target !== null && matchesTarget(key, target)
      ),
    data,
    options
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */

import type { Cache, MutatorOptions, ScopedMutator } from "swr";

/**
 * Structured cache key for SWR with support for grouping and fetcher params.
 *
 * This key format enables advanced cache management features like:
 * - Batch mutations by ID or group
 * - Reading cached data by ID with `useCache()`
 * - Type-safe key handling
 *
 * @template T - The type of the params property (the arguments of the fetcher).
 *   When given, `params` is required and typed in the fetcher. When omitted, `params` is optional
 *
 * @example
 * // Simple key with ID only
 * const key = {
 *   id: 'me'
 * } satisfies SWRKey;
 *
 * @example
 * // Key with typed params, one cache entry per distinct value
 * const key: SWRKey<{ invoiceId: number; locale: string }> = {
 *   id: 'invoice',
 *   params: { invoiceId: 2, locale: 'pt' }
 * };
 * useSWR(key, ({ params }) => api.getInvoice(params.invoiceId, params.locale));
 *
 * @example
 * // Grouped key for related data
 * const key: SWRKey<{ companyId: string }> = {
 *   id: 'members',
 *   group: ['members', 'billing'],
 *   params: { companyId }
 * };
 *
 * @example
 * // Conditional key (null when not ready)
 * const key: SWRKey<{ userId: string }> = userId
 *   ? { id: 'user', params: { userId } }
 *   : null;
 */
export type SWRKey<T = never, TData = never> =
  | ({
      /**
       * Identifier of the request, shared by all its cache entries.
       * Used by `mutateById()` and `useCache()` to find them.
       *
       * @example 'me', 'members', 'invoice'
       */
      id: string;

      /**
       * Optional group name, or list of names, for organizing related caches.
       * Used by `mutateByGroup()` to batch update multiple related caches.
       * A key matches if any of its groups is targeted.
       *
       * @example 'user-data', ['members', 'billing']
       */
      group?: string | string[];
    } & ([TData] extends [never]
      ? unknown
      : {
          /** Exists only in the types: the type of the cached data. Never set it. */
          readonly "~data"?: TData;
        }) &
      ([T] extends [never]
        ? {
            /**
             * Optional arguments of the fetcher, for requests that have any.
             * Each distinct value is its own cache entry, which targets can tell apart.
             *
             * @example { invoiceId: 2 }, { companyId: 'c1', page: 1 }, 'user-123'
             */
            params?: unknown;
          }
        : {
            /**
             * Arguments of the fetcher.
             * Each distinct value is its own cache entry, which targets can tell apart.
             *
             * @example { invoiceId: 2 }, { companyId: 'c1', page: 1 }, 'user-123'
             */
            params: T;
          }))
  | null;

/**
 * What `mutateById()` and `useCache()` look for in the cache.
 *
 * - A string matches every entry with that `id`.
 * - An object matches the entries with that `id` whose `params` have the fields given.
 *   Plain objects match by part, at any depth; other values must be equal.
 *
 * @example
 * // Every invoice in the cache
 * 'invoice'
 *
 * @example
 * // Only invoice 2, in any locale
 * { id: 'invoice', params: { invoiceId: 2 } }
 *
 * @example
 * // A full key also works. It matches entries with more fields in `params`; its group is ignored
 * keys.invoice(2)
 */
export type CacheTarget = string | { id: string; params?: unknown };

/** A `CacheTarget` that hands over the data type of an `SWRKey<T, TData>`. */
export type TypedTarget<TData> =
  string | { id: string; params?: unknown; readonly "~data"?: TData };

type CacheKey = NonNullable<SWRKey>;

/**
 * New data for the matched cache entries, like the `data` argument of SWR's `mutate`.
 *
 * Unlike SWR, `undefined` never clears the cache, not even when a promise or function returns
 * it: use the `clear` option.
 *
 * - A value, including `null`, `0`, `false` and `""`, is written to every matched entry.
 * - A promise is awaited once and its result written to every matched entry.
 * - A function runs once per matched entry, with its current data and its key.
 *
 * @template TData - The type of the cached data
 * @template TResult - The type of the value to write (defaults to `TData`)
 *
 * @example
 * // Write to the API once and update the cache with the response
 * mutateById({ id: 'invoice', params: { invoiceId: 2 } }, api.payInvoice(2))
 *
 * @example
 * // Update each entry from its own current data
 * mutateById('invoice', (invoice, key) => invoice && { ...invoice, paid: true })
 *
 * @remarks
 * Pass a promise, not a function, to write to an API: a function runs once per
 * matched entry, so it would send one request per entry, or none if nothing matches.
 */
export type MutateCacheData<TData, TResult = TData> =
  | TResult
  | Promise<TResult | undefined>
  | ((
      current: TData | undefined,
      key: CacheKey
    ) => TResult | Promise<TResult | undefined> | undefined);

/**
 * Options for `mutateById()` and `mutateByGroup()`.
 *
 * The options of SWR's `mutate`, plus `clear` and `mutate`. Callbacks also
 * receive the key as last argument, to tell apart entries of different shapes.
 *
 * @template TData - The type of the cached data
 * @template TResult - The type of the value to write (defaults to `TData`)
 */
// biome-ignore lint/suspicious/noExplicitAny: same default as SWR's MutatorOptions.
export type MutateCacheOptions<TData = any, TResult = TData> = Omit<
  MutatorOptions<TData, TResult>,
  "optimisticData" | "populateCache" | "revalidate"
> & {
  /**
   * Whether to clear the cached data before anything else.
   *
   * When false (default), the current data stays on screen while it refetches.
   * Set to true to show the loading state instead, such as when the old data
   * belongs to another tenant.
   *
   * @default false
   *
   * @example
   * // Clear and refetch
   * mutateById('members', undefined, { clear: true })
   *
   * @example
   * // Clear without refetching
   * mutateById('members', undefined, { clear: true, revalidate: false })
   */
  clear?: boolean;

  /**
   * The scoped `mutate` to use instead of SWR's global one.
   *
   * Required when the app sets a custom cache with `<SWRConfig value={{ provider }}>`:
   * without it, the call changes nothing.
   *
   * @example
   * const { mutate } = useSWRConfig();
   * mutateByGroup('members', undefined, { mutate });
   */
  mutate?: ScopedMutator;

  /**
   * Data to show at once, while the `data` promise is pending.
   *
   * Rolled back if the promise fails, unless `rollbackOnError` is false.
   *
   * @param committed - The data before the update
   * @param displayed - The data on screen, which may include other optimistic updates
   * @param key - The key of the entry being updated
   * @returns The data to show until the promise settles
   *
   * @example
   * // Different shapes in one group; `shown` is undefined while an entry loads
   * optimisticData: (_, shown, key) =>
   *   shown && (key.id === 'members' ? [...shown, member] : { total: shown.total + 1 })
   */
  optimisticData?:
    | TData
    | ((
        committed: TData | undefined,
        displayed: TData | undefined,
        key: CacheKey
      ) => TData | undefined);

  /**
   * Whether to write the result of `data` to the cache, or how to merge it.
   *
   * Set to false when the API response is not the cached data, such as a
   * created item for a cached list; the refetch brings the real data.
   *
   * @default true
   *
   * @param result - The resolved `data`
   * @param current - The cached data of the entry
   * @param key - The key of the entry being updated
   * @returns The data to cache
   *
   * @example
   * populateCache: (member, list, key) =>
   *   list && key.id === 'members' ? [...list, member] : list
   */
  populateCache?:
    | boolean
    | ((
        result: TResult,
        current: TData | undefined,
        key: CacheKey
      ) => TData | undefined);

  /**
   * Whether to refetch the matched entries that are mounted.
   *
   * A function decides per entry and only applies when `data` is given.
   *
   * @default true
   *
   * @example
   * // Write without refetching
   * mutateById('me', user, { revalidate: false })
   *
   * @example
   * // Refetch only the counter
   * revalidate: (_, key) => key.id === 'count'
   */
  revalidate?: boolean | ((data: TData, key: CacheKey) => boolean);
};

/**
 * Options for `resetCache()`.
 */
export type ResetCacheOptions = {
  /**
   * The cache that `mutate` belongs to, from the same `useSWRConfig()`.
   *
   * Required with `mutate` to also clear `useSWRInfinite` and `useSWRSubscription` data.
   */
  cache?: Cache;

  /**
   * The scoped `mutate` to use instead of SWR's global one.
   *
   * Required when the app sets a custom cache with `<SWRConfig value={{ provider }}>`:
   * without it, the call changes nothing. Pass `cache` with it.
   */
  mutate?: ScopedMutator;

  /**
   * Whether to refetch the mounted entries after clearing them.
   *
   * When false (default), the cache is left empty: for a tenant switch that changes the
   * keys in the same handler, since the new keys fetch on their own.
   * Set to true when the keys stay the same, as on a role change, or already changed.
   *
   * @default false
   *
   * @example
   * // Role change: same keys, new answers
   * resetCache(['me'], { revalidate: true })
   */
  revalidate?: boolean;
};

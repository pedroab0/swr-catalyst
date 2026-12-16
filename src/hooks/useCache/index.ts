import {
  useCallback,
  useEffect,
  useReducer,
  useSyncExternalStore,
} from "react";
import type { Arguments, Cache, Key } from "swr";
import { unstable_serialize, useSWRConfig } from "swr";
import { createCacheHelper } from "swr/_internal";

import type { CacheTarget } from "../../types";

import { extractSWRKey } from "../../utils/extractSWRKey";
import { matchesTarget } from "../../utils/matchesTarget";

// Module-scoped, so the copied file compiles without @types/node; bundlers replace the expression.
declare const process: { env: { NODE_ENV?: string } };

/** Serialized cache keys whose original key matches the target. */
function findEntries(cache: Cache, target: CacheTarget): string[] {
  return [...cache.keys()].filter((cacheKey) => {
    if (/^\$(inf|sub)\$/.test(cacheKey)) {
      return false;
    }
    // `_k` is the original key SWR stores once a useSWR mounts; mutate(filter) reads the same field.
    const original = (cache.get(cacheKey) as { _k?: Arguments } | undefined)
      ?._k;
    const key = extractSWRKey(original);
    return key !== null && matchesTarget(key, target);
  });
}

/**
 * Reads cached data by id, without fetching it.
 *
 * This hook finds the cache entry that matches the target and returns its data. It's useful
 * for showing data fetched elsewhere in the app, such as the signed-in user in a header,
 * without knowing the exact key and without triggering a request.
 *
 * @template TData - The type of the cached data
 *
 * @param target - An `id`, an `{ id, params }` object with partial `params`, a full key,
 *   or `null` to read nothing
 *
 * @returns The data of the only matching entry that has data, or `undefined` if there is none,
 *   or more than one
 *
 * @example
 * // Read the signed-in user
 * const me = useCache<User>('me');
 *
 * @example
 * // Read one invoice among several in the cache
 * const invoice = useCache<Invoice>({ id: 'invoice', params: { invoiceId } });
 *
 * @example
 * // Read nothing until ready
 * const member = useCache<Member>(memberId ? { id: 'member', params: { memberId } } : null);
 *
 * @remarks
 * - Re-renders when any matching entry loads, changes or is cleared
 * - Never blocks or triggers a refetch of the `useSWR` that owns the entry
 * - Empty entries, such as the ones cleared by `resetCache()`, do not count
 * - With more than one entry with data, returns `undefined` and warns in development:
 *   add `params` to the target to pick one
 * - With an `id` or partial `params`, an entry created while this component does not render
 *   is only found on its next render. A full key is always followed
 * - Does not read the `fallback` of `SWRConfig`, which is not stored in the cache
 */
export function useCache<TData = unknown>(
  target: CacheTarget | null
): TData | undefined {
  const { cache } = useSWRConfig();
  const found = target === null ? [] : findEntries(cache, target);
  const foundId = found.join("\n");
  const [, rescan] = useReducer((count: number) => count + 1, 0);

  // useSWR stores the original key in a layout effect, after this render: look again once committed.
  useEffect(() => {
    if (target !== null && findEntries(cache, target).join("\n") !== foundId) {
      rescan();
    }
  });

  // Nothing cached yet: a full key still names its entry, so the first load is heard.
  const watched =
    found.length === 0 && typeof target === "object" && target !== null
      ? [unstable_serialize(target as Key)]
      : found;

  const [, , subscribe] = createCacheHelper<TData>(cache, undefined);
  const watchedId = watched.join("\n");

  // Emptied entries (cleared, or left by a previous tenant) stay in the cache, so only entries with data count.
  const pick = (read: (cacheKey: string) => TData | undefined) => {
    const found = watched.map(read).filter((data) => data !== undefined);
    return found.length === 1 ? found[0] : undefined;
  };

  if (process.env.NODE_ENV !== "production") {
    const withData = watched.filter(
      (cacheKey) => cache.get(cacheKey)?.data !== undefined
    );
    if (withData.length > 1) {
      const id = typeof target === "string" ? target : target?.id;
      console.warn(
        `swr-catalyst: useCache found ${withData.length} entries with data for "${id}". Add params to pick one.`
      );
    }
  }

  return useSyncExternalStore(
    // biome-ignore lint/correctness/useExhaustiveDependencies: watchedId stands for watched.
    useCallback(
      (onChange: () => void) => {
        const stops = watched.map((cacheKey) => subscribe(cacheKey, onChange));
        return () => {
          for (const stop of stops) {
            stop();
          }
        };
      },
      [watchedId, subscribe]
    ),
    () => pick((cacheKey) => cache.get(cacheKey)?.data as TData | undefined),
    () =>
      pick((cacheKey) => createCacheHelper<TData>(cache, cacheKey)[3]()?.data)
  );
}

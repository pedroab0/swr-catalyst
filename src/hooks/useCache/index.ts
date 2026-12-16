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

/** The entries to follow: a full key still names its entry before anything is cached. */
function entriesToWatch(found: string[], target: CacheTarget | null): string[] {
  if (found.length > 0) {
    return found;
  }
  return target && typeof target === "object"
    ? [unstable_serialize(target as Key)]
    : [];
}

/** The data of the only entry that has any. Emptied entries stay in the cache, so they don't count. */
function pickOne<TData>(
  watched: string[],
  read: (cacheKey: string) => TData | undefined
): TData | undefined {
  const withData = watched.map(read).filter((data) => data !== undefined);
  return withData.length === 1 ? withData[0] : undefined;
}

/** Warns in development when more than one entry has data. */
function warnIfAmbiguous(
  cache: Cache,
  watched: string[],
  target: CacheTarget | null
) {
  if (process.env.NODE_ENV === "production") {
    return;
  }
  const count = watched.filter(
    (cacheKey) => cache.get(cacheKey)?.data !== undefined
  ).length;
  if (count > 1) {
    const id = typeof target === "string" ? target : target?.id;
    console.warn(
      `swr-catalyst: useCache found ${count} entries with data for "${id}". Add params to pick one.`
    );
  }
}

/** useSWR stores the original key in a layout effect, after this render: look again once committed. */
function useRescanAfterCommit(
  cache: Cache,
  target: CacheTarget | null,
  foundId: string
) {
  const [, rescan] = useReducer((count: number) => count + 1, 0);
  useEffect(() => {
    if (target !== null && findEntries(cache, target).join("\n") !== foundId) {
      rescan();
    }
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
  useRescanAfterCommit(cache, target, found.join("\n"));

  const watched = entriesToWatch(found, target);
  const [, , subscribe] = createCacheHelper<TData>(cache, undefined);
  const watchedId = watched.join("\n");

  warnIfAmbiguous(cache, watched, target);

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
    () =>
      pickOne(
        watched,
        (cacheKey) => cache.get(cacheKey)?.data as TData | undefined
      ),
    () =>
      pickOne(
        watched,
        (cacheKey) => createCacheHelper<TData>(cache, cacheKey)[3]()?.data
      )
  );
}

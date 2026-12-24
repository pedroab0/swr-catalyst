import { useCallback, useSyncExternalStore } from "react";
import type { Arguments, Cache, Key } from "swr";
import { unstable_serialize, useSWRConfig } from "swr";
import { createCacheHelper } from "swr/_internal";

import type { CacheTarget, TypedTarget } from "../../types";

import { extractSWRKey } from "../../utils/extractSWRKey";
import { matchesTarget } from "../../utils/matchesTarget";

// Module-scoped, so the copied file compiles without @types/node; bundlers replace the expression.
declare const process: { env: { NODE_ENV?: string } };

type Listener = (cacheKeys: Set<string>) => void;

const listenersByCache = new WeakMap<Cache, Set<Listener>>();

/**
 * Follows every key of the cache. SWR only notifies by known key, so `set` and `delete` are wrapped once per cache.
 * Writes of the same tick arrive together: clearing 1,000 entries scans the cache once, not 1,000 times.
 */
function watchCache(cache: Cache, listener: Listener) {
  const listeners = listenersByCache.get(cache) ?? new Set<Listener>();
  if (!listenersByCache.has(cache)) {
    listenersByCache.set(cache, listeners);
    const changed = new Set<string>();
    const flush = () => {
      const cacheKeys = new Set(changed);
      changed.clear();
      for (const notify of listeners) {
        notify(cacheKeys);
      }
    };
    for (const method of ["set", "delete"] as const) {
      const original = cache[method] as (...args: unknown[]) => void;
      // Reflect.set: a frozen provider stays usable, without following it.
      Reflect.set(cache, method, (cacheKey: string, ...rest: unknown[]) => {
        const result = original.call(cache, cacheKey, ...rest);
        if (changed.size === 0) {
          queueMicrotask(flush);
        }
        changed.add(cacheKey);
        return result;
      });
    }
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Whether the target reaches a cache entry. */
function isMatch(cache: Cache, cacheKey: string, target: CacheTarget) {
  if (/^\$(inf|sub)\$/.test(cacheKey)) {
    return false;
  }
  // `_k` is the original key, which SWR only stores once a useSWR mounts; the serialized one covers the rest.
  const original = (cache.get(cacheKey) as { _k?: Arguments } | undefined)?._k;
  const key = extractSWRKey(original ?? cacheKey);
  return key !== null && matchesTarget(key, target);
}

/** The data of the only entry that has any. Emptied entries stay in the cache, so they don't count. */
function pickOne<TData>(
  found: string[],
  read: (cacheKey: string) => unknown
): TData | undefined {
  const withData = found.map(read).filter((data) => data !== undefined);
  return withData.length === 1 ? (withData[0] as TData) : undefined;
}

/** Warns in development when more than one entry has data. */
function warnIfAmbiguous(
  cache: Cache,
  find: () => string[],
  target: CacheTarget | null
) {
  if (process.env.NODE_ENV === "production") {
    return;
  }
  const count = find().filter(
    (cacheKey) => cache.get(cacheKey)?.data !== undefined
  ).length;
  if (count > 1) {
    const id = typeof target === "string" ? target : target?.id;
    console.warn(
      `swr-catalyst: useCache found ${count} entries with data for "${id}". Add params to pick one.`
    );
  }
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
 * - A whole key picks its own entry, even when other entries match it with more `params`
 * - Follows entries created at any time, by wrapping the `set` and `delete` of the cache
 * - Does not read the `fallback` of `SWRConfig`, which is not stored in the cache
 */
export function useCache<TData = unknown>(
  target: TypedTarget<TData> | null
): TData | undefined {
  const { cache } = useSWRConfig();
  // The entry a whole key names: it wins over the ones that only have more params.
  const exact =
    typeof target === "string" ? "" : unstable_serialize(target as Key);

  const find = () => {
    if (target === null) {
      return [];
    }
    return cache.get(exact)?.data !== undefined
      ? [exact]
      : [...cache.keys()].filter((cacheKey) =>
          isMatch(cache, cacheKey, target)
        );
  };

  warnIfAmbiguous(cache, find, target);

  return useSyncExternalStore(
    useCallback(
      (onChange: () => void) =>
        watchCache(cache, (cacheKeys) => {
          if (
            target !== null &&
            [...cacheKeys].some(
              (cacheKey) =>
                cacheKey === exact || isMatch(cache, cacheKey, target)
            )
          ) {
            onChange();
          }
        }),
      [cache, target, exact]
    ),
    () => pickOne<TData>(find(), (cacheKey) => cache.get(cacheKey)?.data),
    () =>
      pickOne<TData>(
        find(),
        (cacheKey) => createCacheHelper(cache, cacheKey)[3]()?.data
      )
  );
}

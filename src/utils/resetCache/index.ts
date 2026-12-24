import type { Arguments, Cache } from "swr";
import { mutate as globalMutate, SWRConfig } from "swr";
import {
  createCacheHelper,
  revalidateEvents,
  SWRGlobalState,
} from "swr/_internal";

import type { ResetCacheOptions } from "../../types";

import { clearKey } from "../clearKey";
import { extractSWRKey } from "../extractSWRKey";
import { warnIfNoCache } from "../warnIfNoCache";

/** The parts used of SWR's internal tuple. The last one, a clear counter, exists from 2.5 on. */
type State = {
  0: Record<string, ((event: number | undefined, options: object) => void)[]>;
  2: Record<string, unknown>;
  8: number;
};

/** Forgets what SWR keeps outside the cache: preloads, kept data and dedupe markers. */
function dropInternals(cache: Cache, isCleared: (cacheKey: string) => boolean) {
  const state = SWRGlobalState.get(cache) as unknown as State | undefined;
  // Undefined when `swr/_internal` is a second copy (React Native 0.79 to 0.88): the entries are still cleared.
  if (!state) {
    return;
  }
  const { 0: revalidators, 2: fetches } = state;
  const preloads = SWRGlobalState.get(globalCache)?.[3] ?? {};
  // SWR 2.5+: drops the pages an in-flight useSWRInfinite would still write.
  state[8] += 1;
  for (const cacheKey of Object.keys(preloads).filter(isCleared)) {
    delete preloads[cacheKey];
  }
  for (const cacheKey of Object.keys(revalidators).filter(isCleared)) {
    for (const run of revalidators[cacheKey] ?? []) {
      // SWR 2.5+: drops the data kept by keepPreviousData.
      run((revalidateEvents as { UNLOAD_EVENT?: number }).UNLOAD_EVENT, {
        revalidate: false,
      });
    }
  }
  // A marker left here makes SWR skip the fetch of a key that mounts again within dedupingInterval.
  for (const cacheKey of Object.keys(fetches).filter(isCleared)) {
    delete fetches[cacheKey];
    createCacheHelper<unknown, { isLoading?: boolean; isValidating?: boolean }>(
      cache,
      cacheKey
    )[1]({
      isLoading: false,
      isValidating: false,
    });
  }
}

// From the public entry: on React Native, Metro may bundle a second copy of `swr/_internal`, with another cache.
const globalCache = SWRConfig.defaultValue.cache;

/**
 * Clears all SWR cache entries, except the ones with the preserved ids.
 *
 * This function is meant for moments when the whole cache becomes stale at once, such as
 * a tenant switch or a logout. Unlike `mutateById()`, it also clears keys that are not in
 * the `SWRKey` format, such as plain strings.
 *
 * @param preservedIds - Optional id or list of ids to keep as they are, such as the signed-in user
 * @param options - Optional settings:
 *   - `revalidate`: Whether to refetch the mounted entries after clearing them (default: false)
 *   - `mutate`: Scoped `mutate` from `useSWRConfig()` for custom `<SWRConfig provider>` caches
 *   - `cache`: The `cache` that comes with that `mutate`; without it, `useSWRInfinite` is not cleared
 *
 * @returns Promise that resolves when the cache is cleared, or, with `revalidate`, when the
 *   refetch of the mounted entries ends. A failed refetch still resolves, with the error in `useSWR`
 *
 * @example
 * // Tenant switch, with the tenant in the keys: the new keys fetch on their own
 * setCompanyId(companyId);
 * resetCache(['me']);
 *
 * @example
 * // Role change: same keys, new answers
 * await resetCache(['me'], { revalidate: true });
 *
 * @remarks
 * - Responses still in flight when the cache is cleared are discarded, so the old data never returns
 * - Unmounted entries are refetched when they mount again
 * - The `fallback` of `SWRConfig` is not in the cache, so it stays: on logout, prefer a full page load
 */
export async function resetCache(
  preservedIds: string | readonly string[] = [],
  {
    mutate = globalMutate,
    cache = mutate === globalMutate ? globalCache : undefined,
    revalidate = false,
  }: ResetCacheOptions = {}
): Promise<void> {
  const idList = [preservedIds].flat();
  const matches = (cacheKey?: Arguments) => {
    const key = extractSWRKey(
      typeof cacheKey === "string"
        ? cacheKey.replace(/^\$(inf|sub)\$/, "")
        : cacheKey
    );
    return key === null || !idList.includes(key.id);
  };
  // `_k` is missing in entries written before any useSWR; the serialized key still has the id.
  const isCleared = (cacheKey: string) =>
    matches((cache?.get(cacheKey) as { _k?: Arguments })?._k ?? cacheKey);

  // A filter skips useSWRInfinite and useSWRSubscription; without the cache, it is all there is.
  const targets = cache ? [...cache.keys()].filter(isCleared) : [matches];

  if (cache) {
    warnIfNoCache(mutate, [...cache.keys()].length);
    dropInternals(cache, isCleared);
  }

  // Not awaited: the refetch must start in the same tick, or a render sees no data with `isLoading: false`.
  const cleared = targets.map((target) => clearKey(mutate, target));

  if (revalidate) {
    await Promise.all(targets.map((target) => mutate(target as Arguments)));
  }
  await Promise.all(cleared);
}

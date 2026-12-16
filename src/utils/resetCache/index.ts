import type { Arguments } from "swr";
import { mutate as globalMutate } from "swr";

import type { ResetCacheOptions } from "../../types";

import { extractSWRKey } from "../extractSWRKey";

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
 *
 * @returns Promise that resolves when the cache is cleared, or, with `revalidate`, when the
 *   refetch of the mounted entries ends. A failed refetch still resolves, with the error in `useSWR`
 *
 * @example
 * // Tenant switch: keep the user, refetch everything else
 * await resetCache(['me'], { revalidate: true });
 *
 * @example
 * // Logout: clear everything, without refetching
 * await resetCache();
 *
 * @remarks
 * - Responses still in flight when the cache is cleared are discarded, so the old data never returns
 * - Unmounted entries are refetched when they mount again
 */
export async function resetCache(
  preservedIds: string | string[] = [],
  { mutate = globalMutate, revalidate = false }: ResetCacheOptions = {}
): Promise<void> {
  const idList = [preservedIds].flat();
  const matches = (cacheKey: Arguments) => {
    const key = extractSWRKey(cacheKey);
    return key === null || !idList.includes(key.id);
  };

  await mutate(matches, undefined, { revalidate: false });

  if (revalidate) {
    await mutate(matches);
  }
}

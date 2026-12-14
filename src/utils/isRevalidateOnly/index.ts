import type { MutatorOptions } from "swr";

/**
 * Checks whether a mutate call should only refetch, keeping the cached data on screen.
 *
 * SWR keeps the current data only when `mutate` receives no data argument at all;
 * an explicit `undefined` overwrites the cache entry before refetching.
 */
export function isRevalidateOnly(
  data: unknown,
  options?: boolean | MutatorOptions
): boolean {
  const revalidate = typeof options === "object" ? options.revalidate : options;

  return data === undefined && (revalidate ?? true) === true;
}

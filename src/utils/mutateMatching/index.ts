import type { Arguments, MutatorOptions } from "swr";
import { mutate as globalMutate } from "swr";

import type { MutateCacheData, MutateCacheOptions, SWRKey } from "../../types";

import { extractSWRKey } from "../extractSWRKey";

// Module-scoped, so the copied file compiles without @types/node; bundlers replace the expression.
declare const process: { env: { NODE_ENV?: string } };

type CacheKey = NonNullable<SWRKey>;

/** Appends the key to the arguments of a callback; other values pass through. */
function withKey(value: unknown, key: CacheKey) {
  return typeof value === "function"
    ? (...args: unknown[]) => value(...args, key)
    : value;
}

/**
 * Clears, writes or revalidates all SWR cache entries accepted by a predicate.
 *
 * Shared by `mutateById()` and `mutateByGroup()`, which only differ in how they match keys.
 * Calls SWR's `mutate` once per matched key, so callbacks can receive the key.
 *
 * @template TData - The type of the cached data
 * @template TResult - The type of the value to write
 *
 * @param isMatch - Whether a structured key should be mutated
 * @param data - New data for the matched entries, or `undefined` to only clear or revalidate
 * @param options - SWR mutator options, plus `clear` and `mutate`
 *
 * @returns Promise that resolves when every matched entry is written or refetched
 * @throws The original error if the `data` promise or function fails, unless `throwOnError` is false
 */
export async function mutateMatching<TData, TResult>(
  isMatch: (key: CacheKey) => boolean,
  data: MutateCacheData<TData, TResult> | undefined,
  {
    clear = false,
    mutate = globalMutate,
    optimisticData,
    populateCache = true,
    ...options
  }: MutateCacheOptions<TData, TResult> = {}
): Promise<void> {
  const keys: CacheKey[] = [];

  // SWR's filter is the only way to list keys; returning false leaves them untouched.
  await mutate((cacheKey: Arguments) => {
    const key = extractSWRKey(cacheKey);
    if (key && isMatch(key)) {
      keys.push(key);
    }
    return false;
  });

  if (clear) {
    await Promise.all(
      keys.map((key) => mutate(key, undefined, { revalidate: false }))
    );
  }

  if (data !== undefined) {
    if (
      process.env.NODE_ENV !== "production" &&
      keys.length > 1 &&
      typeof data !== "function" &&
      populateCache === true
    ) {
      console.warn(
        `swr-catalyst: the same data was written to ${keys.length} entries (${keys
          .map((key) => key.id)
          .join(", ")}). Narrow the target or pass a function.`
      );
    }

    const writes = keys.map((key) =>
      mutate(key, withKey(data, key), {
        ...options,
        optimisticData: withKey(optimisticData, key),
        populateCache: withKey(populateCache, key),
      } as MutatorOptions)
    );

    // With no matching key SWR never sees the promise, so its error is handled here.
    if (keys.length === 0 && typeof data !== "function") {
      const pending = Promise.resolve(data);
      await (options.throwOnError === false
        ? pending.catch(() => undefined)
        : pending);
    }

    await Promise.all(writes);
  } else if (options.revalidate !== false) {
    // No data argument: SWR keeps the cached data only when it is omitted.
    await Promise.all(keys.map((key) => mutate(key)));
  }
}

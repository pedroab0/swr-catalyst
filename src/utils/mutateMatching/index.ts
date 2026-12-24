import type { Arguments, MutatorOptions } from "swr";
import { mutate as globalMutate } from "swr";

import type { MutateCacheData, MutateCacheOptions, SWRKey } from "../../types";

import { clearKey } from "../clearKey";
import { extractSWRKey } from "../extractSWRKey";
import { warnIfNoCache } from "../warnIfNoCache";

// Module-scoped, so the copied file compiles without @types/node; bundlers replace the expression.
declare const process: { env: { NODE_ENV?: string } };

type CacheKey = NonNullable<SWRKey>;

/** Appends the key to the arguments of a callback; other values pass through. */
function withKey(
  value: unknown,
  key: CacheKey,
  onThrow: (error: unknown) => unknown
) {
  return typeof value === "function"
    ? (...args: unknown[]) => {
        try {
          return value(...args, key);
        } catch (error) {
          return onThrow(error);
        }
      }
    : value;
}

/** Writes one entry. */
async function write(
  mutate: NonNullable<MutateCacheOptions["mutate"]>,
  { cacheKey, key }: Match,
  data: unknown,
  { optimisticData, populateCache, revalidate, ...options }: MutateCacheOptions
) {
  let isFrozen = false;
  const freeze = (error: unknown) => {
    isFrozen = true;
    throw error;
  };
  try {
    // SWR only rolls back when `data` rejects, not when it throws.
    await mutate(
      cacheKey,
      withKey(data, key, (error) => Promise.reject(error)),
      {
        ...options,
        optimisticData: withKey(optimisticData, key, freeze),
        populateCache:
          populateCache === true
            ? (result: unknown, current: unknown) =>
                result === undefined ? current : result
            : withKey(populateCache, key, freeze),
        revalidate:
          typeof revalidate === "function"
            ? (shown: unknown) => revalidate(shown, key)
            : revalidate,
      } as MutatorOptions
    );
  } catch (error) {
    if (isFrozen) {
      // SWR leaves the mutation open when a callback throws, and would discard every later fetch.
      await mutate(cacheKey, (committed: unknown) => committed, {
        revalidate: revalidate !== false,
      });
    }
    throw error;
  }
}

type Match = { cacheKey: Arguments; key: CacheKey };

/** Lists the structured keys accepted by the predicate. */
function listMatches(
  mutate: NonNullable<MutateCacheOptions["mutate"]>,
  isMatch: (key: CacheKey) => boolean
): Match[] {
  const matches: Match[] = [];
  let entries = 0;
  // SWR's filter is the only way to list keys, and runs before mutate returns.
  void mutate((cacheKey: Arguments) => {
    entries += 1;
    const key = extractSWRKey(cacheKey);
    if (key && isMatch(key)) {
      matches.push({ cacheKey, key });
    }
    return false;
  });
  warnIfNoCache(mutate, entries);
  return matches;
}

/** Warns in development when one value is written to several entries. */
function warnIfSameData(
  keys: CacheKey[],
  data: unknown,
  populateCache: unknown
) {
  if (process.env.NODE_ENV === "production" || keys.length < 2) {
    return;
  }
  if (typeof data === "function" || populateCache !== true) {
    return;
  }
  console.warn(
    `swr-catalyst: the same data was written to ${keys.length} entries (${keys
      .map((key) => key.id)
      .join(", ")}). Narrow the target or pass a function.`
  );
}

/** With no matching key SWR never sees the promise, so its error is handled here. */
async function settleUnwritten(data: unknown, throwOnError?: boolean) {
  if (typeof data === "function") {
    return;
  }
  const pending = Promise.resolve(data);
  await (throwOnError === false ? pending.catch(() => undefined) : pending);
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
    throwOnError = true,
    ...options
  }: MutateCacheOptions<TData, TResult> = {}
): Promise<void> {
  const matches = listMatches(mutate, isMatch);

  if (clear) {
    // Not awaited: SWR clears before returning, and waiting would let a later call go first.
    for (const { cacheKey } of matches) {
      void clearKey(mutate, cacheKey);
    }
  }

  if (data !== undefined) {
    warnIfSameData(
      matches.map(({ key }) => key),
      data,
      populateCache
    );
    if (matches.length === 0) {
      await settleUnwritten(data, throwOnError);
      return;
    }
    if (data instanceof Promise) {
      // A callback that throws leaves the promise without a handler.
      data.catch(() => undefined);
    }
    await Promise.all(
      matches.map((match) =>
        write(mutate, match, data, {
          ...options,
          optimisticData,
          populateCache,
          throwOnError,
        } as MutateCacheOptions)
      )
    );
  } else if (options.revalidate !== false) {
    // No data argument: SWR keeps the cached data only when it is omitted.
    await Promise.all(matches.map(({ cacheKey }) => mutate(cacheKey)));
  }
}

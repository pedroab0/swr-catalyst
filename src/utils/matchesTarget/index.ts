import { unstable_serialize } from "swr";

import type { CacheTarget, SWRKey } from "../../types";

type CacheKey = NonNullable<SWRKey>;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Object.prototype.toString.call(value) === "[object Object]";
}

/** Plain objects match by the fields given; anything else must be equal the way SWR compares keys. */
function matchesParams(params: unknown, expected: unknown): boolean {
  if (isPlainObject(expected)) {
    const actual = isPlainObject(params) ? params : {};
    return Object.keys(expected).every((field) =>
      matchesParams(actual[field], expected[field])
    );
  }
  return unstable_serialize([params]) === unstable_serialize([expected]);
}

/**
 * Checks whether a structured cache key is reached by a target.
 *
 * A string target matches by `id`. An object target also compares `params` when given:
 * plain objects match by the fields given, at any depth, and other values must be equal
 * the way SWR compares keys.
 *
 * @param key - The structured key of a cache entry
 * @param target - An `id`, or an `{ id, params }` object with partial `params`
 * @returns `true` if the key is reached by the target
 *
 * @example
 * matchesTarget({ id: 'invoice', params: { invoiceId: 2, locale: 'pt' } }, { id: 'invoice', params: { invoiceId: 2 } });
 * // Returns: true
 */
export function matchesTarget(key: CacheKey, target: CacheTarget): boolean {
  if (typeof target === "string") {
    return key.id === target;
  }
  return (
    key.id === target.id &&
    (!("params" in target) || matchesParams(key.params, target.params))
  );
}

import { useState } from "react";

import type { SWRKey } from "@/types";

import { deepEqual } from "./utils";
import { isNullish } from "./utils/isNullish";

/**
 * Normalizes an `SWRKey` by validating `id` and `data` and omitting `group` when `undefined`.
 *
 * @template T - Type of the `data` property
 * @param key - Input SWR key or `null`
 * @returns Normalized key object, or `null` when `key`, `id`, or `data` is missing/empty
 */
function normalizeKey<T>(key: SWRKey<T> | null): SWRKey<T> | null {
  if (!key) {
    return null;
  }

  const { id, group, data } = key;

  if (!id || isNullish(data) || data === "") {
    return null;
  }

  return (
    group !== undefined ? { data, group, id } : { data, id }
  ) as SWRKey<T>;
}

/**
 * Checks whether two normalized `SWRKey` values are structurally equal.
 *
 * @template T - Type of the `data` property
 * @param a - Previous normalized key
 * @param b - Next normalized key
 * @returns `true` if `id`, `group`, and deeply compared `data` all match
 */
function isSameSWRKey<T>(a: SWRKey<T> | null, b: SWRKey<T> | null): boolean {
  if (a === b) {
    return true;
  }

  if (!(a && b)) {
    return false;
  }

  return a.id === b.id && a.group === b.group && deepEqual(a.data, b.data);
}

/**
 * Creates a stable reference for SWR keys to prevent unnecessary re-renders.
 *
 * This hook memoizes the SWR key based on its individual properties (`id`, `group`, `data`)
 * using structural deep equality comparison, keeping object identity stable across renders
 * when values have not changed.
 *
 * @template T - The type of the data property in the SWR key
 *
 * @param key - The SWR key object to stabilize, or `null` if not ready
 *
 * @returns A memoized SWR key with stable reference, or `null` if key is `null` or invalid
 */
export function useStableKey<T = unknown>(
  key: SWRKey<T> | null
): SWRKey<T> | null {
  const normalized = normalizeKey(key);
  const [stableKey, setStableKey] = useState<SWRKey<T> | null>(normalized);

  if (!isSameSWRKey(stableKey, normalized)) {
    setStableKey(normalized);
    return normalized;
  }

  return stableKey;
}

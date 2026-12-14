import { isNullish } from "../isNullish";

/**
 * Compares two arrays element-by-element using structural deep equality.
 *
 * @param a - First array
 * @param b - Second array
 * @param seen - Visited object pairs for circular reference tracking
 * @returns `true` if both arrays have equal length and deeply equal elements
 */
function compareArrays(
  a: unknown[],
  b: unknown[],
  seen: WeakMap<object, object>
): boolean {
  if (a.length !== b.length) {
    return false;
  }

  for (let i = 0; i < a.length; i += 1) {
    if (!deepEqualInternal(a[i], b[i], seen)) {
      return false;
    }
  }

  return true;
}

/**
 * Compares two `Map` instances by size, keys, and deeply equal values.
 *
 * @param a - First map
 * @param b - Second map
 * @param seen - Visited object pairs for circular reference tracking
 * @returns `true` if both maps have identical keys and deeply equal values
 */
function compareMaps(
  a: Map<unknown, unknown>,
  b: Map<unknown, unknown>,
  seen: WeakMap<object, object>
): boolean {
  if (a.size !== b.size) {
    return false;
  }

  for (const [key, val] of a) {
    if (!(b.has(key) && deepEqualInternal(val, b.get(key), seen))) {
      return false;
    }
  }

  return true;
}

/**
 * Compares two `Set` instances by size and membership.
 *
 * @param a - First set
 * @param b - Second set
 * @returns `true` if both sets contain the same elements
 */
function compareSets(a: Set<unknown>, b: Set<unknown>): boolean {
  if (a.size !== b.size) {
    return false;
  }

  for (const item of a) {
    if (!b.has(item)) {
      return false;
    }
  }

  return true;
}

/**
 * Compares two plain objects by own enumerable keys (order-independent) and values.
 *
 * @param a - First object record
 * @param b - Second object record
 * @param seen - Visited object pairs for circular reference tracking
 * @returns `true` if both objects have the same own keys and deeply equal values
 */
function compareRecords(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
  seen: WeakMap<object, object>
): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);

  if (keysA.length !== keysB.length) {
    return false;
  }

  for (const key of keysA) {
    if (!(Object.hasOwn(b, key) && deepEqualInternal(a[key], b[key], seen))) {
      return false;
    }
  }

  return true;
}

/**
 * Recursive deep equality implementation with cycle detection via `WeakMap`.
 *
 * @param a - First value
 * @param b - Second value
 * @param seen - Visited object pairs for circular reference tracking
 * @returns `true` if `a` and `b` are structurally equal
 */
function deepEqualInternal(
  a: unknown,
  b: unknown,
  seen: WeakMap<object, object>
): boolean {
  if (Object.is(a, b)) {
    return true;
  }

  if (isNullish(a) || isNullish(b)) {
    return false;
  }

  if (typeof a !== "object" || typeof b !== "object") {
    return false;
  }

  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) {
    return false;
  }

  if (a instanceof Date && b instanceof Date) {
    return Object.is(a.getTime(), b.getTime());
  }

  if (a instanceof RegExp && b instanceof RegExp) {
    return a.source === b.source && a.flags === b.flags;
  }

  if (seen.get(a) === b) {
    return true;
  }
  seen.set(a, b);

  if (Array.isArray(a) && Array.isArray(b)) {
    return compareArrays(a, b, seen);
  }

  if (a instanceof Map && b instanceof Map) {
    return compareMaps(a, b, seen);
  }

  if (a instanceof Set && b instanceof Set) {
    return compareSets(a, b);
  }

  return compareRecords(
    a as Record<string, unknown>,
    b as Record<string, unknown>,
    seen
  );
}

/**
 * Performs a structural deep equality check between two values.
 *
 * Handles primitives (including `NaN`), arrays, plain objects (key-order independent),
 * `Date`, `RegExp`, `Map`, `Set`, and circular references safely.
 *
 * @param a - First value to compare
 * @param b - Second value to compare
 * @returns True if values are deeply equal, false otherwise
 */
export function deepEqual(a: unknown, b: unknown): boolean {
  return deepEqualInternal(a, b, new WeakMap());
}

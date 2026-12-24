import type { Arguments } from "swr";

import type { SWRKey } from "../../types";

type ParseResult = [value: unknown, nextIndex: number];

/**
 * Checks whether an unknown value is a structured `SWRKey` object with a string `id`.
 *
 * @param value - Candidate value to validate
 * @returns `true` if `value` is a non-null object containing a string `id` property
 */
function isValidKeyObject(value: unknown): value is NonNullable<SWRKey> {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string"
  );
}

/** A group name or a list of group names. */
function isGroup(value: unknown): value is string | string[] {
  return (
    typeof value === "string" ||
    (Array.isArray(value) && value.every((item) => typeof item === "string"))
  );
}

/**
 * Parses a JSON-escaped quoted string starting at `start` (must point to `"`).
 *
 * Respects backslash escapes (`\"`, `\\`, `\n`, `\t`, `\uXXXX`) and decodes the
 * literal using `JSON.parse`.
 *
 * @param input - Full serialized SWR key string
 * @param start - Index of the opening `"` character
 * @returns A `[decodedString, nextIndex]` tuple, or `null` if unterminated or invalid
 */
function parseQuoted(input: string, start: number): ParseResult | null {
  for (let i = start + 1; i < input.length; i += 1) {
    if (input[i] === "\\") {
      i += 1;
    } else if (input[i] === '"') {
      try {
        return [JSON.parse(input.slice(start, i + 1)), i + 1];
      } catch {
        return null;
      }
    }
  }
  return null;
}

/**
 * Parses an unquoted primitive or special token up to the next `,` delimiter.
 *
 * Converts `"undefined"`, booleans, `null`, and numbers to their native JS values,
 * while preserving SWR-specific unquoted tokens (e.g. `Date`, `RegExp`, `5~`, `NaN`)
 * as raw strings instead of failing the whole key parse.
 *
 * @param input - Full serialized SWR key string
 * @param start - Starting index of the token
 * @returns A `[parsedValue, nextIndex]` tuple pointing at the delimiter or end of input
 */
function parseToken(input: string, start: number): ParseResult {
  const comma = input.indexOf(",", start);
  const end = comma === -1 ? input.length : comma;
  const raw = input.slice(start, end);

  if (raw === "undefined") {
    return [undefined, end];
  }

  try {
    return [JSON.parse(raw), end];
  } catch {
    return [raw, end];
  }
}

/**
 * Dispatches parsing of a single serialized SWR value based on its leading character:
 * - `"` → quoted string (`parseQuoted`)
 * - `#` → object (`parseObject`)
 * - `@` → array (`parseArray`)
 * - anything else → primitive/special token (`parseToken`)
 *
 * @param input - Full serialized SWR key string
 * @param start - Starting index of the value
 * @returns A `[value, nextIndex]` tuple, or `null` if malformed
 */
function parseValue(input: string, start: number): ParseResult | null {
  const ch = input[start];
  if (ch === '"') {
    return parseQuoted(input, start);
  }
  if (ch === "#") {
    return parseObject(input, start);
  }
  if (ch === "@") {
    return parseArray(input, start);
  }
  return parseToken(input, start);
}

/**
 * Parses an SWR `stableHash` serialized array starting at `start` (must point to `@`).
 *
 * SWR serializes arrays as `@item1,item2,` (each element followed by `,`, terminated
 * when another `,` or end-of-string is reached).
 *
 * @param input - Full serialized SWR key string
 * @param start - Index of the opening `@` character
 * @returns A `[parsedArray, nextIndex]` tuple, or `null` if any element is malformed
 */
function parseArray(input: string, start: number): ParseResult | null {
  const arr: unknown[] = [];
  let i = start + 1;

  while (i < input.length && input[i] !== ",") {
    const parsed = parseValue(input, i);
    if (!parsed) {
      return null;
    }
    arr.push(parsed[0]);
    i = parsed[1] + (input[parsed[1]] === "," ? 1 : 0);
  }

  return [arr, i];
}

/**
 * Parses an SWR `stableHash` serialized object starting at `start` (must point to `#`).
 *
 * SWR serializes objects as `#key1:val1,key2:val2,`. When `isRoot` is `true`, the
 * top-level `id` property is required to be a quoted string so malformed keys like
 * `#id:user-1` are rejected.
 *
 * @param input - Full serialized SWR key string
 * @param start - Index of the opening `#` character
 * @param isRoot - Whether this object is the root `SWRKey` being extracted
 * @returns A `[parsedObject, nextIndex]` tuple, or `null` if malformed
 */
function parseObject(
  input: string,
  start: number,
  isRoot = false
): ParseResult | null {
  const obj: Record<string, unknown> = {};
  let i = start + 1;

  while (i < input.length && input[i] !== ",") {
    const colon = input.indexOf(":", i);
    if (colon === -1) {
      return null;
    }

    const prop = input.slice(i, colon);
    const valStart = colon + 1;

    if (isRoot && prop === "id" && input[valStart] !== '"') {
      return null;
    }

    const parsed = parseValue(input, valStart);
    if (!parsed) {
      return null;
    }

    obj[prop] = parsed[0];
    i = parsed[1] + (input[parsed[1]] === "," ? 1 : 0);
  }

  return [obj, i];
}

/**
 * Safely extracts a typed `SWRKey` object from any SWR cache key.
 *
 * Uses three strategies in order:
 * 1. **Direct object check**: returns the key directly if it already has a string `id`
 * 2. **SWR `stableHash` parser**: depth-aware top-level parser for `#...` strings that
 *    preserves nested objects/arrays/primitives in `params`, decodes JSON escapes, and
 *    prevents nested fields inside `params` from spoofing top-level `id`/`group`
 * 3. **JSON fallback**: parses JSON-serialized key objects with a string `id`
 *
 * @param cacheKey - The SWR cache key to extract from (object or serialized string)
 * @returns Parsed `SWRKey` object, or `null` if extraction fails
 *
 * @example
 * // Direct object
 * extractSWRKey({ id: 'todos', params: { page: 1 } })
 * // Returns: { id: 'todos', params: { page: 1 } }
 *
 * @example
 * // Serialized SWR key with nested params and a group list
 * extractSWRKey('#params:#page:1,,id:"todos",group:@"tasks","lists",,')
 * // Returns: { id: 'todos', group: ['tasks', 'lists'], params: { page: 1 } }
 *
 * @example
 * // JSON fallback
 * extractSWRKey('{"id":"todos","params":{"page":1}}')
 * // Returns: { id: 'todos', params: { page: 1 } }
 */
export function extractSWRKey(cacheKey: Arguments): SWRKey | null {
  if (isValidKeyObject(cacheKey)) {
    return cacheKey;
  }

  if (typeof cacheKey !== "string") {
    return null;
  }

  if (cacheKey.startsWith("#")) {
    const parsed = parseObject(cacheKey, 0, true)?.[0];
    if (!isValidKeyObject(parsed)) {
      return null;
    }
    const key: NonNullable<SWRKey> = { id: parsed.id };
    if (isGroup(parsed.group)) {
      key.group = parsed.group;
    }
    if ("params" in parsed) {
      key.params = parsed.params;
    }
    return key;
  }

  // A failed JSON.parse is slow, and most keys of an app are plain strings.
  if (!cacheKey.startsWith("{")) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(cacheKey);
    if (isValidKeyObject(parsed)) {
      return parsed;
    }
  } catch {
    // Not valid JSON
  }

  return null;
}

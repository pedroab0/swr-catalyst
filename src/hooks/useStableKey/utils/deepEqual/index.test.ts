import { describe, expect, it } from "vitest";

import { deepEqual } from "./index";

describe("deepEqual", () => {
  it("returns true for identical references", () => {
    const obj = { a: 1 };
    expect(deepEqual(obj, obj)).toBe(true);
  });

  it("returns true for deeply equal objects regardless of key order", () => {
    expect(
      deepEqual({ a: 1, b: { c: 2, d: 3 } }, { b: { d: 3, c: 2 }, a: 1 })
    ).toBe(true);
  });

  it("returns false for different objects or mismatched keys", () => {
    expect(deepEqual({ a: 1 }, { a: 2 })).toBe(false);
    expect(deepEqual({ a: 1 }, { a: 1, b: undefined })).toBe(false);
    expect(deepEqual({ a: 1 }, { b: 1 })).toBe(false);
  });

  it("handles null, undefined, and NaN correctly", () => {
    expect(deepEqual(null, null)).toBe(true);
    expect(deepEqual(undefined, undefined)).toBe(true);
    expect(deepEqual(null, undefined)).toBe(false);
    expect(deepEqual({ a: 1 }, null)).toBe(false);
    expect(deepEqual(null, { a: 1 })).toBe(false);
    expect(deepEqual(Number.NaN, Number.NaN)).toBe(true);
    expect(deepEqual({ a: Number.NaN }, { a: null })).toBe(false);
  });

  it("handles arrays correctly", () => {
    expect(deepEqual([1, { a: 2 }], [1, { a: 2 }])).toBe(true);
    expect(deepEqual([1, 2], [1, 2, 3])).toBe(false);
    expect(deepEqual([undefined], [null])).toBe(false);
    expect(deepEqual([1, 2], { 0: 1, 1: 2 })).toBe(false);
  });

  it("handles Date, RegExp, Map, and Set without false positives", () => {
    expect(deepEqual(new Date(1000), new Date(1000))).toBe(true);
    expect(deepEqual(new Date(1000), new Date(2000))).toBe(false);
    expect(deepEqual(new Date(Number.NaN), new Date(Number.NaN))).toBe(true);

    expect(deepEqual(/abc/gi, /abc/gi)).toBe(true);
    expect(deepEqual(/abc/g, /abc/i)).toBe(false);
    expect(deepEqual(/abc/, /xyz/)).toBe(false);

    expect(deepEqual(new Set([1, 2]), new Set([1, 2]))).toBe(true);
    expect(deepEqual(new Set([1]), new Set([2]))).toBe(false);
    expect(deepEqual(new Set([1]), new Set([1, 2]))).toBe(false);

    expect(
      deepEqual(new Map([["a", { x: 1 }]]), new Map([["a", { x: 1 }]]))
    ).toBe(true);
    expect(deepEqual(new Map([["a", 1]]), new Map([["b", 1]]))).toBe(false);
    expect(deepEqual(new Map([["a", 1]]), new Map([["a", 2]]))).toBe(false);
    expect(
      deepEqual(
        new Map([["a", 1]]),
        new Map([
          ["a", 1],
          ["b", 2],
        ])
      )
    ).toBe(false);

    expect(deepEqual(new Set([1]), {})).toBe(false);
  });

  it("returns false for different types", () => {
    expect(deepEqual({ a: 1 }, "string")).toBe(false);
    expect(deepEqual(1, "1")).toBe(false);
  });

  it("handles circular references safely without throwing", () => {
    const circularA: Record<string, unknown> = { a: 1 };
    circularA.self = circularA;

    const circularB: Record<string, unknown> = { a: 1 };
    circularB.self = circularB;

    expect(deepEqual(circularA, { a: 1 })).toBe(false);
    expect(deepEqual(circularA, circularB)).toBe(true);
  });
});

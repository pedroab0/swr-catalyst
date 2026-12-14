import { type Key, unstable_serialize } from "swr";
import { describe, expect, it } from "vitest";

import type { SWRKey } from "@/types";

import { extractSWRKey } from "./index";

describe("extractSWRKey", () => {
  it("should return the same object if it is a valid SWRKey object", () => {
    const key: SWRKey = {
      data: { name: "John" },
      group: "users",
      id: "user-1",
    };
    expect(extractSWRKey(key)).toBe(key);
  });

  it("should extract data from a serialized SWRKey string", () => {
    const keyString = '#id:"user-1",group:"users",data:"some-data"';
    const expected = { data: "some-data", group: "users", id: "user-1" };
    expect(extractSWRKey(keyString)).toEqual(expected);
  });

  it("should handle serialized string with missing parts", () => {
    const keyString = '#id:"user-1"';
    const expected = { data: undefined, group: undefined, id: "user-1" };
    expect(extractSWRKey(keyString)).toEqual(expected);
  });

  it("should handle escaped quotes, newlines, tabs, backslashes, and unicode", () => {
    const original: SWRKey<string> = {
      data: '/api/todos?filter="active"&path=a\\b\t日本語',
      group: 'grp\\"1',
      id: 'user"admin\nline2',
    };
    const serialized = unstable_serialize(original as Key);

    expect(extractSWRKey(serialized)).toEqual(original);
  });

  it("should not match nested group fields inside object data", () => {
    const serialized = unstable_serialize({
      data: { group: "fake-group", url: "/api/todos" },
      id: "todos",
    } as Key);

    const extracted = extractSWRKey(serialized);
    expect(extracted).toEqual({
      data: { group: "fake-group", url: "/api/todos" },
      group: undefined,
      id: "todos",
    });
  });

  it("should parse keys with nested objects, arrays, numbers, booleans, and null in data", () => {
    const original = {
      data: {
        active: false,
        empty: null,
        nested: { tags: [1, 2, true] },
        page: 0,
      },
      group: "lists",
      id: "todos",
    };
    const serialized = unstable_serialize(original as Key);

    expect(extractSWRKey(serialized)).toEqual(original);
  });

  it("should parse keys when SWR serializes another property before id", () => {
    const serialized = unstable_serialize({
      data: "/api/todos",
      id: "todos",
      z: 1,
    } as Key);

    expect(extractSWRKey(serialized)).toEqual({
      data: "/api/todos",
      group: undefined,
      id: "todos",
    });
  });

  it("should handle non-quoted special tokens like Date and RegExp in data", () => {
    const serialized = unstable_serialize({
      data: new Date("2025-01-01T00:00:00.000Z"),
      group: "dates",
      id: "events",
    } as Key);

    const extracted = extractSWRKey(serialized);
    expect(extracted?.id).toBe("events");
    expect(extracted?.group).toBe("dates");
    expect(extracted?.data).toBe("2025-01-01T00:00:00.000Z");
  });

  it("should return null for a simple string that does not match", () => {
    expect(extractSWRKey("simple-key")).toBeNull();
  });

  it("should return null for a non-SWRKey object or null/undefined/array", () => {
    expect(extractSWRKey({ name: "John" } as any)).toBeNull();
    expect(extractSWRKey(null)).toBeNull();
    expect(extractSWRKey(undefined)).toBeNull();
    expect(extractSWRKey(["a", "b"] as any)).toBeNull();
  });

  it("should return null for non-string, non-object inputs", () => {
    expect(extractSWRKey(123 as any)).toBeNull();
    expect(extractSWRKey(true as any)).toBeNull();
  });

  it("should return null for malformed serialized strings", () => {
    expect(extractSWRKey("#id:user-1")).toBeNull();
    expect(extractSWRKey('#id:"unterminated')).toBeNull();
    expect(extractSWRKey("#broken")).toBeNull();
    expect(extractSWRKey('#group:"only-group",')).toBeNull();
    expect(extractSWRKey('#id:"x",data:@#bad')).toBeNull();
    expect(extractSWRKey('#id:"\\x"')).toBeNull();
  });

  it("should extract data from a JSON format string (future-proofing)", () => {
    const keyString = '{"id":"user-1","group":"users","data":"some-data"}';
    const expected = { data: "some-data", group: "users", id: "user-1" };
    expect(extractSWRKey(keyString)).toEqual(expected);
  });

  it("should return null for JSON strings missing a string id", () => {
    expect(extractSWRKey('{"not-id":"1"}')).toBeNull();
    expect(extractSWRKey('{"id":123}')).toBeNull();
  });
});

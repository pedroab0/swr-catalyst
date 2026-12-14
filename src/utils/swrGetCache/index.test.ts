import { type Cache, type Key, unstable_serialize } from "swr";
import { describe, expect, it, vi } from "vitest";

import type { SWRKey } from "@/types";

import { swrGetCache } from "./index";

describe("swrGetCache", () => {
  it("should get cache entry using SWR serialized key from a real Map cache", () => {
    const key: SWRKey = { data: "/api/todos", id: "todos" };
    const cachedEntry = {
      data: [{ id: 1, title: "Test" }],
      isValidating: false,
    };

    const realCache = new Map<string, unknown>();
    realCache.set(unstable_serialize(key as Key), cachedEntry);

    const result = swrGetCache(realCache as unknown as Cache, {
      data: "/api/todos",
      id: "todos",
    });

    expect(result).toBe(cachedEntry);
  });

  it("should match entries regardless of object property insertion order", () => {
    const keyA: SWRKey = { data: "/api/todos", group: "tasks", id: "todos" };
    const keyB: SWRKey = { id: "todos", data: "/api/todos", group: "tasks" };
    const cachedEntry = { data: ["item-1"] };

    const realCache = new Map<string, unknown>();
    realCache.set(unstable_serialize(keyA as Key), cachedEntry);

    const result = swrGetCache(realCache as unknown as Cache, keyB);

    expect(result).toBe(cachedEntry);
  });

  it("should return undefined for null key without querying cache", () => {
    const mockCache = new Map<string, unknown>();
    const getSpy = vi.spyOn(mockCache, "get");

    const result = swrGetCache(mockCache as unknown as Cache, null);

    expect(getSpy).not.toHaveBeenCalled();
    expect(result).toBeUndefined();
  });

  it("should return undefined on cache miss", () => {
    const key: SWRKey = { data: "/api/todos", id: "todos" };
    const realCache = new Map<string, unknown>();

    const result = swrGetCache(realCache as unknown as Cache, key);

    expect(result).toBeUndefined();
  });
});

import { describe, expect, it, vi } from "vitest";

import type { SWRKey } from "@/types";

import { swrMutate } from "./index";

describe("swrMutate", () => {
  it("should call mutate with key cast to any", async () => {
    const mockMutate = vi.fn().mockResolvedValue(undefined);
    const key: SWRKey = { data: "/api/todos", id: "todos" };
    const data = [{ id: 1, title: "Test" }];

    await swrMutate(mockMutate as any, key, data, false);

    expect(mockMutate).toHaveBeenCalledWith(key, data, false);
  });

  it("should work without data parameter", async () => {
    const mockMutate = vi.fn().mockResolvedValue(undefined);
    const key: SWRKey = { data: "/api/todos", group: "lists", id: "todos" };

    await swrMutate(mockMutate as any, key);

    expect(mockMutate).toHaveBeenCalledWith(key);
  });

  it("should keep cached data with `true` and clear it with `false`", async () => {
    const mockMutate = vi.fn().mockResolvedValue(undefined);
    const key: SWRKey = { data: "/api/todos", id: "todos" };

    await swrMutate(mockMutate as any, key, undefined, true);
    await swrMutate(mockMutate as any, key, undefined, false);

    expect(mockMutate.mock.calls).toEqual([[key], [key, undefined, false]]);
  });

  it("should support MutatorOptions object as fourth argument", async () => {
    const mockMutate = vi.fn().mockResolvedValue(undefined);
    const key: SWRKey = { data: "/api/todos", id: "todos" };

    await swrMutate(mockMutate as any, key, [1, 2], {
      populateCache: true,
      revalidate: false,
    });

    expect(mockMutate).toHaveBeenCalledWith(key, [1, 2], {
      populateCache: true,
      revalidate: false,
    });
  });

  it("should resolve undefined without calling mutate when key is null", async () => {
    const mockMutate = vi.fn().mockResolvedValue(undefined);

    const result = await swrMutate(mockMutate as any, null, [1, 2], false);

    expect(result).toBeUndefined();
    expect(mockMutate).not.toHaveBeenCalled();
  });
});

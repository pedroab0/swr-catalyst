import { waitFor } from "@testing-library/react";
import useSWR, { useSWRConfig } from "swr";
import { describe, expect, it } from "vitest";

import type { SWRKey } from "@/types";
import type { Todo } from "../helpers";

import { swrGetCache } from "@/utils";
import { fetchTodos, renderHookWithSWR } from "../helpers";

describe("swrGetCache - Integration Tests", () => {
  it("should read populated SWR cache entry for a structured key", async () => {
    const key: SWRKey<string> = {
      data: "/api/todos",
      group: "tasks",
      id: "todos",
    };

    const { result } = renderHookWithSWR(() => {
      const swr = useSWR<Todo[]>(key, fetchTodos);
      const { cache } = useSWRConfig();

      return { cache, swr };
    });

    await waitFor(() => expect(result.current.swr.data).toBeDefined());

    const entry = swrGetCache(result.current.cache, {
      data: "/api/todos",
      group: "tasks",
      id: "todos",
    });

    expect(entry?.data).toEqual(result.current.swr.data);
  });

  it("should return undefined for unpopulated or null keys", () => {
    const { result } = renderHookWithSWR(() => useSWRConfig());

    expect(
      swrGetCache(result.current.cache, {
        data: "/api/missing",
        id: "missing",
      })
    ).toBeUndefined();
    expect(swrGetCache(result.current.cache, null)).toBeUndefined();
  });
});

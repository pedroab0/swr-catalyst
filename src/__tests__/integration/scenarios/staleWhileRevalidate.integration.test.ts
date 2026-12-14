import { act, waitFor } from "@testing-library/react";
import type { ScopedMutator } from "swr";
import useSWR, { useSWRConfig } from "swr";
import { describe, expect, it } from "vitest";

import { mutateByGroup, mutateById, resetCache } from "@/utils";
import { renderHookWithSWR } from "../helpers";

import { useSWRCreate } from "@/hooks";

const key = { data: "/list", group: "tasks", id: "list" };

const wait = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const slowRefetch = async () => {
  await wait(20);
  return ["a", "b"];
};

/**
 * Mounts a list already loaded as `["a"]` and records `data` on every render:
 * checking only the final state would hide data that disappears mid-refetch.
 */
async function setup(
  refetch: () => Promise<string[]>,
  { optimistic = false } = {}
) {
  const frames: (string[] | undefined)[] = [];
  let fetchCount = 0;

  const { result } = renderHookWithSWR(() => {
    const { data, error } = useSWR<string[]>(
      key,
      () => {
        fetchCount += 1;
        return fetchCount === 1 ? Promise.resolve(["a"]) : refetch();
      },
      { shouldRetryOnError: false }
    );
    frames.push(data);

    const create = useSWRCreate<string, string[]>(
      key,
      (item) => Promise.resolve(item),
      optimistic
        ? { optimisticUpdate: (current, item) => [...(current ?? []), item] }
        : {}
    );
    const { mutate } = useSWRConfig();

    return { create, data, error, mutate };
  });

  await waitFor(() => expect(result.current.data).toEqual(["a"]));
  frames.length = 0;

  return { frames, getFetchCount: () => fetchCount, result };
}

describe("stale-while-revalidate", () => {
  it.each([false, true])(
    "should keep data on screen while trigger refetches (optimistic: %s)",
    async (optimistic) => {
      const { frames, result } = await setup(slowRefetch, { optimistic });

      await act(async () => {
        await result.current.create.trigger("b");
        await wait(40);
      });

      expect(result.current.data).toEqual(["a", "b"]);
      expect(frames).not.toContain(undefined);
    }
  );

  it("should keep data when the refetch after trigger fails", async () => {
    const { frames, result } = await setup(() =>
      Promise.reject(new Error("500"))
    );

    await act(async () => {
      await result.current.create.trigger("b");
      await wait(20);
    });

    expect(result.current.data).toEqual(["a"]);
    expect(result.current.error).toEqual(new Error("500"));
    expect(frames).not.toContain(undefined);
  });

  it("should resolve trigger before the refetch finishes", async () => {
    let finishRefetch!: (data: string[]) => void;
    const { result } = await setup(
      () =>
        new Promise((resolve) => {
          finishRefetch = resolve;
        })
    );

    await act(async () => {
      await result.current.create.trigger("b");
    });

    expect(result.current.create.isMutating).toBe(false);
    expect(result.current.data).toEqual(["a"]);

    act(() => finishRefetch(["a", "b"]));
    await waitFor(() => expect(result.current.data).toEqual(["a", "b"]));
  });

  it.each([
    {
      name: "mutateById",
      run: (mutate: ScopedMutator) =>
        mutateById("list", undefined, undefined, mutate),
    },
    {
      name: "mutateById with revalidate: true",
      run: (mutate: ScopedMutator) =>
        mutateById("list", undefined, { revalidate: true }, mutate),
    },
    {
      name: "mutateByGroup",
      run: (mutate: ScopedMutator) =>
        mutateByGroup("tasks", undefined, undefined, mutate),
    },
  ])("should keep data and resolve with fresh data: $name", async ({ run }) => {
    const { frames, result } = await setup(slowRefetch);

    await act(() => run(result.current.mutate));

    expect(result.current.data).toEqual(["a", "b"]);
    expect(frames).not.toContain(undefined);
  });

  it("should clear without refetching when mutateById gets revalidate: false", async () => {
    const { getFetchCount, result } = await setup(slowRefetch);

    await act(async () => {
      await mutateById(
        "list",
        undefined,
        { revalidate: false },
        result.current.mutate
      );
      await wait(20);
    });

    expect(result.current.data).toBeUndefined();
    expect(getFetchCount()).toBe(1);
  });

  it("should clear without refetching when resetCache gets no options", async () => {
    const { getFetchCount, result } = await setup(slowRefetch);

    await act(async () => {
      await resetCache(null, result.current.mutate);
      await wait(20);
    });

    expect(result.current.data).toBeUndefined();
    expect(getFetchCount()).toBe(1);
  });

  it("should clear and refetch when resetCache gets revalidate: true", async () => {
    const { getFetchCount, result } = await setup(slowRefetch);

    // Not awaited: on SWR 2.0.0 the promise also covers the refetch.
    act(() => {
      resetCache(null, result.current.mutate, { revalidate: true });
    });
    expect(result.current.data).toBeUndefined();

    await waitFor(() => expect(result.current.data).toEqual(["a", "b"]));
    expect(getFetchCount()).toBe(2);
  });
});

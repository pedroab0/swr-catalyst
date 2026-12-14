import { act, renderHook, waitFor } from "@testing-library/react";
import { expectTypeOf, vi } from "vitest";

import type { MutationError } from "@/errors";
import type { SWRKey } from "@/types";

import { useSWRCreate } from "./index";

const mutate = vi.fn();
const cacheGet = vi.fn();
const cache = { delete: vi.fn(), get: cacheGet, set: vi.fn() };

vi.mock("swr", async (importOriginal) => {
  const original = await importOriginal<typeof import("swr")>();
  return {
    ...original,
    useSWRConfig: () => ({
      cache,
      mutate,
    }),
  };
});

describe("useSWRCreate", () => {
  beforeEach(() => {
    mutate.mockReset().mockResolvedValue(undefined);
    cacheGet.mockReset();
  });

  it("should set isMutating state during creation", async () => {
    let resolvePromise: (value: unknown) => void;
    const createFn = vi.fn(
      () =>
        new Promise((resolve) => {
          resolvePromise = resolve;
        })
    );
    const testKey: SWRKey = { data: "/api/test", id: "test-key" };
    const { result } = renderHook(() => useSWRCreate(testKey, createFn));

    act(() => {
      result.current.trigger({});
    });

    await waitFor(() => expect(result.current.isMutating).toBe(true));

    await act(() => {
      resolvePromise({});
    });

    expect(result.current.isMutating).toBe(false);
  });

  it("should set the error state on failure", async () => {
    const error = new Error("Failed");
    const createFn = vi.fn().mockRejectedValue(error);
    const testKey: SWRKey = { data: "/api/test", id: "test-key" };
    const { result } = renderHook(() => useSWRCreate(testKey, createFn));

    await act(async () => {
      try {
        await result.current.trigger({});
      } catch {
        // ignore
      }
    });

    expect(result.current.error).toBeTruthy();
    expect(result.current.error?.name).toBe("MutationError");
    expect((result.current.error as any).originalError).toBe(error);
    expect(result.current.isMutating).toBe(false);
  });

  it("should apply optimistic update before API call", async () => {
    const createFn = vi.fn().mockResolvedValue({ id: 1, title: "New" });
    const testKey: SWRKey = { data: "/api/test", id: "test-key" };
    const optimisticUpdate = vi.fn((current, newData) => [
      ...(current || []),
      newData,
    ]);

    cacheGet.mockReturnValue({ data: [{ id: 0, title: "Old" }] });

    const { result } = renderHook(() =>
      useSWRCreate(testKey, createFn, { optimisticUpdate })
    );

    await act(async () => {
      await result.current.trigger({ title: "New" });
    });

    expect(optimisticUpdate).toHaveBeenCalledWith([{ id: 0, title: "Old" }], {
      title: "New",
    });
    expect(mutate).toHaveBeenCalledTimes(2);
  });

  it("should rollback optimistic update on error", async () => {
    const error = new Error("API Error");
    const createFn = vi.fn().mockRejectedValue(error);
    const testKey: SWRKey = { data: "/api/test", id: "test-key" };
    const originalData = [{ id: 1, title: "Original" }];

    cacheGet.mockReturnValue({ data: originalData });

    const { result } = renderHook(() =>
      useSWRCreate(testKey, createFn, {
        optimisticUpdate: (current: any[] | undefined, newData: any) => [
          ...(current || []),
          newData,
        ],
        rollbackOnError: true,
      })
    );

    await act(async () => {
      try {
        await result.current.trigger({ title: "New" });
      } catch {
        // ignore
      }
    });

    expect(mutate).toHaveBeenCalledWith(testKey, originalData, false);
  });

  it("should not rollback when rollbackOnError is false", async () => {
    const error = new Error("API Error");
    const createFn = vi.fn().mockRejectedValue(error);
    const testKey: SWRKey = { data: "/api/test", id: "test-key" };

    cacheGet.mockReturnValue({ data: [] });

    const { result } = renderHook(() =>
      useSWRCreate(testKey, createFn, {
        optimisticUpdate: (current: any[] | undefined, newData: any) => [
          ...(current || []),
          newData,
        ],
        rollbackOnError: false,
      })
    );

    await act(async () => {
      try {
        await result.current.trigger({ title: "New" });
      } catch {
        // ignore
      }
    });

    expect(mutate).toHaveBeenCalledTimes(1);
  });

  it("should clear error state on successful retry", async () => {
    const createFn = vi
      .fn()
      .mockRejectedValueOnce(new Error("First fail"))
      .mockResolvedValueOnce({ id: 1 });

    const testKey: SWRKey = { data: "/api/test", id: "test-key" };
    const { result } = renderHook(() => useSWRCreate(testKey, createFn));

    await act(async () => {
      try {
        await result.current.trigger({});
      } catch {
        // ignore
      }
    });

    expect(result.current.error).toBeTruthy();

    await act(async () => {
      await result.current.trigger({});
    });

    expect(result.current.error).toBeNull();
  });

  it("should return created data from trigger", async () => {
    const createdData = { id: 123, title: "Created" };
    const createFn = vi.fn().mockResolvedValue(createdData);
    const testKey: SWRKey = { data: "/api/test", id: "test-key" };

    const { result } = renderHook(() => useSWRCreate(testKey, createFn));

    let returnedData: unknown;
    await act(async () => {
      returnedData = await result.current.trigger({ title: "New" });
    });

    expect(returnedData).toEqual(createdData);
  });

  it("should not update state if component unmounts before trigger", async () => {
    const createFn = vi.fn().mockResolvedValue({ id: 1 });
    const testKey: SWRKey = { data: "/api/test", id: "test-key" };

    const { result, unmount } = renderHook(() =>
      useSWRCreate(testKey, createFn)
    );

    unmount();

    await act(async () => {
      await result.current.trigger({});
    });

    expect(createFn).not.toHaveBeenCalled();
  });

  it("should return data even if component unmounts during mutation", async () => {
    const createdData = { id: 1, title: "Created" };
    const createFn = vi.fn().mockResolvedValue(createdData);
    const testKey: SWRKey = { data: "/api/test", id: "test-key" };

    const { result, unmount } = renderHook(() =>
      useSWRCreate(testKey, createFn)
    );

    let returnedData: unknown;
    const triggerPromise = act(async () => {
      const promise = result.current.trigger({ title: "New" });
      unmount();
      returnedData = await promise;
    });

    await triggerPromise;
    expect(returnedData).toEqual(createdData);
  });

  it("should handle optimistic update with undefined cache", async () => {
    const createFn = vi.fn().mockResolvedValue({ id: 1 });
    const testKey: SWRKey = { data: "/api/test", id: "test-key" };

    cacheGet.mockReturnValue(undefined);

    const { result } = renderHook(() =>
      useSWRCreate(testKey, createFn, {
        optimisticUpdate: (_, newData) => [newData],
      })
    );

    await act(async () => {
      await result.current.trigger({ title: "New" });
    });

    expect(mutate).toHaveBeenCalled();
  });

  it("should rollback to undefined when cache started empty", async () => {
    const error = new Error("API Error");
    const createFn = vi.fn().mockRejectedValue(error);
    const testKey: SWRKey = { data: "/api/test", id: "test-key" };

    cacheGet.mockReturnValue(undefined);

    const { result } = renderHook(() =>
      useSWRCreate(testKey, createFn, {
        optimisticUpdate: (_, newData) => [newData],
        rollbackOnError: true,
      })
    );

    await act(async () => {
      await expect(result.current.trigger({ title: "New" })).rejects.toThrow(
        "API Error"
      );
    });

    expect(result.current.error).toBeTruthy();
    expect(mutate).toHaveBeenCalledWith(testKey, undefined, false);
  });

  it("should handle error without optimistic update", async () => {
    const error = new Error("API Error");
    const createFn = vi.fn().mockRejectedValue(error);
    const testKey: SWRKey = { data: "/api/test", id: "test-key" };

    const { result } = renderHook(() => useSWRCreate(testKey, createFn));

    await act(async () => {
      try {
        await result.current.trigger({ title: "New" });
      } catch {
        // ignore
      }
    });

    expect(result.current.error).toBeTruthy();
    expect(mutate).not.toHaveBeenCalledWith(testKey, expect.anything(), false);
  });

  it("should create without optimistic update", async () => {
    const createdData = { id: 1, title: "Created" };
    const createFn = vi.fn().mockResolvedValue(createdData);
    const testKey: SWRKey = { data: "/api/test", id: "test-key" };

    const { result } = renderHook(() => useSWRCreate(testKey, createFn));

    await act(async () => {
      await result.current.trigger({ title: "New" });
    });

    expect(mutate).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBeNull();
  });

  it("should reset isMutating and set error when optimisticUpdate throws", async () => {
    const createFn = vi.fn().mockResolvedValue({ id: 1 });
    const testKey: SWRKey = { data: "/api/test", id: "test-key" };

    const { result } = renderHook(() =>
      useSWRCreate(testKey, createFn, {
        optimisticUpdate: () => {
          throw new Error("Optimistic computation failed");
        },
      })
    );

    let thrownError: unknown;
    await act(async () => {
      try {
        await result.current.trigger({ title: "New" });
      } catch (err) {
        thrownError = err;
      }
    });

    expect(thrownError).toBeInstanceOf(Error);
    expect(result.current.isMutating).toBe(false);
    expect(result.current.error?.name).toBe("MutationError");
    expect(result.current.error?.message).toContain(
      "Optimistic computation failed"
    );
    expect(createFn).not.toHaveBeenCalled();
    expect(mutate).not.toHaveBeenCalled();
  });

  it("should accept a string-data SWRKey with a differently typed payload", async () => {
    type TodoInput = { title: string; completed: boolean };
    type Todo = TodoInput & { id: number };

    const stringKey: SWRKey<string> = { data: "/api/todos", id: "todos" };
    const createFn = vi
      .fn<(input: TodoInput) => Promise<Todo>>()
      .mockResolvedValue({ completed: false, id: 1, title: "Typed" });

    const { result } = renderHook(() =>
      useSWRCreate<TodoInput, Todo[]>(stringKey, createFn)
    );

    await act(async () => {
      await result.current.trigger({ completed: false, title: "Typed" });
    });

    expect(createFn).toHaveBeenCalledWith({
      completed: false,
      title: "Typed",
    });
    expect(mutate).toHaveBeenCalledWith(stringKey, undefined, undefined);
  });

  it("should keep trigger reference stable across renders with inline callbacks", () => {
    const testKey: SWRKey = { data: "/api/test", id: "test-key" };

    const { result, rerender } = renderHook(
      ({ suffix }: { suffix: string }) =>
        useSWRCreate(
          testKey,
          async (data: { title: string }) => ({
            title: `${data.title}-${suffix}`,
          }),
          {
            optimisticUpdate: (current: unknown[] | undefined, data) => [
              ...(current ?? []),
              data,
            ],
          }
        ),
      { initialProps: { suffix: "v1" } }
    );

    const firstTrigger = result.current.trigger;
    rerender({ suffix: "v2" });

    expect(result.current.trigger).toBe(firstTrigger);
  });

  it("should still revalidate cache when component unmounts mid-mutation", async () => {
    let resolveCreate!: (value: unknown) => void;
    const createFn = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveCreate = resolve;
        })
    );
    const testKey: SWRKey = { data: "/api/test", id: "test-key" };

    const { result, unmount } = renderHook(() =>
      useSWRCreate(testKey, createFn)
    );

    let returnedData: unknown;
    await act(async () => {
      const promise = result.current.trigger({ title: "New" });
      unmount();
      resolveCreate({ id: 1, title: "New" });
      returnedData = await promise;
    });

    expect(returnedData).toEqual({ id: 1, title: "New" });
    expect(mutate).toHaveBeenCalledWith(testKey, undefined, undefined);
  });

  it("should not rollback optimistic update if revalidation fails after mutation succeeds", async () => {
    const createFn = vi.fn().mockResolvedValue({ id: 1, title: "Saved" });
    const testKey: SWRKey = { data: "/api/test", id: "test-key" };
    const originalData = [{ id: 0, title: "Old" }];

    cacheGet.mockReturnValue({ data: originalData });
    mutate
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("GET revalidation failed"));

    const { result } = renderHook(() =>
      useSWRCreate(testKey, createFn, {
        optimisticUpdate: (current: unknown[] | undefined, newData) => [
          ...(current ?? []),
          newData,
        ],
        rollbackOnError: true,
      })
    );

    await act(async () => {
      await expect(result.current.trigger({ title: "Saved" })).rejects.toThrow(
        "GET revalidation failed"
      );
    });

    expect(result.current.isMutating).toBe(false);
    expect(mutate).toHaveBeenCalledTimes(2);
    expect(mutate).not.toHaveBeenCalledWith(testKey, originalData, false);
  });

  it("should execute mutation without touching cache when key is null", async () => {
    const createFn = vi.fn().mockResolvedValue({ id: 1 });

    const { result } = renderHook(() =>
      useSWRCreate(null, createFn, {
        optimisticUpdate: () => [],
      })
    );

    let returned: unknown;
    await act(async () => {
      returned = await result.current.trigger({ title: "No key" });
    });

    expect(returned).toEqual({ id: 1 });
    expect(createFn).toHaveBeenCalledTimes(1);
    expect(mutate).not.toHaveBeenCalled();
  });

  it("should infer trigger return type and default error type to MutationError", () => {
    type CreatedTodo = { id: number; title: string };
    const testKey: SWRKey<string> = { data: "/api/todos", id: "todos" };
    const createFn = async (input: {
      title: string;
    }): Promise<CreatedTodo> => ({
      id: 1,
      title: input.title,
    });

    const { result } = renderHook(() => useSWRCreate(testKey, createFn));

    expectTypeOf(result.current.error).toEqualTypeOf<MutationError | null>();
    expectTypeOf(result.current.trigger).returns.toEqualTypeOf<
      Promise<CreatedTodo | undefined>
    >();
  });
});

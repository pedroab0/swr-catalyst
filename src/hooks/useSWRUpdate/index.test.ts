import { act, renderHook, waitFor } from "@testing-library/react";
import { vi } from "vitest";

import type { SWRKey } from "@/types";

import { useSWRUpdate } from "./index";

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

describe("useSWRUpdate", () => {
  const testKey: SWRKey = { data: "/api/todos", id: "todos" };

  beforeEach(() => {
    mutate.mockReset().mockResolvedValue(undefined);
    cacheGet.mockReset();
  });

  it("should set isMutating state during update", async () => {
    let resolvePromise: (value: unknown) => void;
    const updateFn = vi.fn(
      () =>
        new Promise((resolve) => {
          resolvePromise = resolve;
        })
    );
    const { result } = renderHook(() => useSWRUpdate(testKey, updateFn));

    act(() => {
      result.current.trigger(1, {});
    });

    await waitFor(() => expect(result.current.isMutating).toBe(true));

    await act(() => {
      resolvePromise({});
    });

    expect(result.current.isMutating).toBe(false);
  });

  it("should set the error state on failure", async () => {
    const error = new Error("Failed");
    const updateFn = vi.fn().mockRejectedValue(error);
    const { result } = renderHook(() => useSWRUpdate(testKey, updateFn));

    await act(async () => {
      try {
        await result.current.trigger(1, {});
      } catch {
        // ignore
      }
    });

    expect(result.current.error).toBeTruthy();
    expect(result.current.error?.name).toBe("MutationError");
    expect((result.current.error as any).originalError).toBe(error);
    expect(result.current.isMutating).toBe(false);
  });

  it("should apply optimistic update with id and data", async () => {
    const updateFn = vi.fn().mockResolvedValue({ id: 1, title: "Updated" });
    const optimisticUpdate = vi.fn((current, { id, data }) =>
      (current || []).map((item: any) =>
        item.id === id ? { ...item, ...data } : item
      )
    );

    cacheGet.mockReturnValue({
      data: [
        { id: 1, title: "Old" },
        { id: 2, title: "Other" },
      ],
    });

    const { result } = renderHook(() =>
      useSWRUpdate(testKey, updateFn, { optimisticUpdate })
    );

    await act(async () => {
      await result.current.trigger(1, { title: "Updated" });
    });

    expect(optimisticUpdate).toHaveBeenCalledWith(
      [
        { id: 1, title: "Old" },
        { id: 2, title: "Other" },
      ],
      { data: { title: "Updated" }, id: 1 }
    );
  });

  it("should rollback optimistic update on error", async () => {
    const error = new Error("Update failed");
    const updateFn = vi.fn().mockRejectedValue(error);
    const originalData = [{ id: 1, title: "Original" }];

    cacheGet.mockReturnValue({ data: originalData });

    const { result } = renderHook(() =>
      useSWRUpdate(testKey, updateFn, {
        optimisticUpdate: (current: any[] | undefined, { id, data }: any) =>
          (current || []).map((item: any) =>
            item.id === id ? { ...item, ...data } : item
          ),
        rollbackOnError: true,
      })
    );

    await act(async () => {
      try {
        await result.current.trigger(1, { title: "Updated" });
      } catch {
        // ignore
      }
    });

    expect(mutate).toHaveBeenCalledWith(testKey, originalData, false);
  });

  it("should return updated data from trigger", async () => {
    const updatedData = { completed: true, id: 1, title: "Updated" };
    const updateFn = vi.fn().mockResolvedValue(updatedData);

    const { result } = renderHook(() => useSWRUpdate(testKey, updateFn));

    let returnedData: unknown;
    await act(async () => {
      returnedData = await result.current.trigger(1, { completed: true });
    });

    expect(returnedData).toEqual(updatedData);
  });

  it("should not update state if component unmounts before trigger", async () => {
    const updateFn = vi.fn().mockResolvedValue({ id: 1 });

    const { result, unmount } = renderHook(() =>
      useSWRUpdate(testKey, updateFn)
    );

    unmount();

    await act(async () => {
      await result.current.trigger(1, {});
    });

    expect(updateFn).not.toHaveBeenCalled();
  });

  it("should return data even if component unmounts during mutation", async () => {
    const updatedData = { id: 1, title: "Updated" };
    const updateFn = vi.fn().mockResolvedValue(updatedData);

    const { result, unmount } = renderHook(() =>
      useSWRUpdate(testKey, updateFn)
    );

    let returnedData: unknown;
    const triggerPromise = act(async () => {
      const promise = result.current.trigger(1, { title: "Updated" });
      unmount();
      returnedData = await promise;
    });

    await triggerPromise;
    expect(returnedData).toEqual(updatedData);
  });

  it("should handle optimistic update with undefined cache", async () => {
    const updateFn = vi.fn().mockResolvedValue({ id: 1 });

    cacheGet.mockReturnValue(undefined);

    const { result } = renderHook(() =>
      useSWRUpdate(testKey, updateFn, {
        optimisticUpdate: (_, { id, data }) => [{ id, ...data }],
      })
    );

    await act(async () => {
      await result.current.trigger(1, { title: "New" });
    });

    expect(mutate).toHaveBeenCalled();
  });

  it("should rollback to undefined when cache started empty", async () => {
    const error = new Error("Update failed");
    const updateFn = vi.fn().mockRejectedValue(error);

    cacheGet.mockReturnValue(undefined);

    const { result } = renderHook(() =>
      useSWRUpdate(testKey, updateFn, {
        optimisticUpdate: (_, { id, data }) => [{ id, ...data }],
        rollbackOnError: true,
      })
    );

    await act(async () => {
      await expect(
        result.current.trigger(1, { title: "Updated" })
      ).rejects.toThrow("Update failed");
    });

    expect(result.current.error).toBeTruthy();
    expect(mutate).toHaveBeenCalledWith(testKey, undefined, false);
  });

  it("should handle string id parameter", async () => {
    const updateFn = vi.fn().mockResolvedValue({ id: "abc", title: "Updated" });

    const { result } = renderHook(() => useSWRUpdate(testKey, updateFn));

    await act(async () => {
      await result.current.trigger("abc", { title: "Updated" });
    });

    expect(updateFn).toHaveBeenCalledWith("abc", { title: "Updated" });
  });

  it("should not rollback when rollbackOnError is false", async () => {
    const error = new Error("Update failed");
    const updateFn = vi.fn().mockRejectedValue(error);

    cacheGet.mockReturnValue({ data: [{ id: 1, title: "Old" }] });

    const { result } = renderHook(() =>
      useSWRUpdate(testKey, updateFn, {
        optimisticUpdate: (current: any[] | undefined, { id, data }: any) =>
          (current || []).map((item) =>
            item.id === id ? { ...item, ...data } : item
          ),
        rollbackOnError: false,
      })
    );

    await act(async () => {
      try {
        await result.current.trigger(1, { title: "Updated" });
      } catch {
        // ignore
      }
    });

    expect(mutate).toHaveBeenCalledTimes(1);
  });

  it("should handle error without optimistic update", async () => {
    const error = new Error("Update failed");
    const updateFn = vi.fn().mockRejectedValue(error);

    const { result } = renderHook(() => useSWRUpdate(testKey, updateFn));

    await act(async () => {
      try {
        await result.current.trigger(1, { title: "Updated" });
      } catch {
        // ignore
      }
    });

    expect(result.current.error).toBeTruthy();
    expect(mutate).not.toHaveBeenCalledWith(testKey, expect.anything(), false);
  });

  it("should update without optimistic update", async () => {
    const updatedData = { id: 1, title: "Updated" };
    const updateFn = vi.fn().mockResolvedValue(updatedData);

    const { result } = renderHook(() => useSWRUpdate(testKey, updateFn));

    await act(async () => {
      await result.current.trigger(1, { title: "Updated" });
    });

    expect(mutate).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBeNull();
  });

  it("should reset isMutating and set error when optimisticUpdate throws", async () => {
    const updateFn = vi.fn().mockResolvedValue({ id: 1 });

    const { result } = renderHook(() =>
      useSWRUpdate(testKey, updateFn, {
        optimisticUpdate: () => {
          throw new Error("Optimistic update failed");
        },
      })
    );

    let thrownError: unknown;
    await act(async () => {
      try {
        await result.current.trigger(1, { title: "Updated" });
      } catch (err) {
        thrownError = err;
      }
    });

    expect(thrownError).toBeInstanceOf(Error);
    expect(result.current.isMutating).toBe(false);
    expect(result.current.error?.name).toBe("MutationError");
    expect(result.current.error?.message).toContain("Optimistic update failed");
    expect(updateFn).not.toHaveBeenCalled();
    expect(mutate).not.toHaveBeenCalled();
  });
});

import { act, waitFor } from "@testing-library/react";
import useSWR from "swr";
import { describe, expect, it } from "vitest";

import type { SWRKey } from "@/types";
import type { Todo } from "../helpers";

import { createTodo, fetchTodos, renderHookWithSWR } from "../helpers";

import { useSWRCreate } from "@/hooks";

describe("useSWRCreate - Integration Tests", () => {
  const todosKey: SWRKey<Todo> = {
    data: { completed: false, id: 1, title: "" },
    id: "todos",
  };

  it("should create item and update real SWR cache", async () => {
    const { result } = renderHookWithSWR(() => {
      const swr = useSWR(todosKey, fetchTodos);

      const create = useSWRCreate(todosKey, createTodo);

      return { create, swr };
    });

    await waitFor(() => expect(result.current.swr.data).toBeDefined());

    const initialCount = result.current.swr.data?.length ?? 0;

    expect(initialCount).toBeGreaterThan(0);

    await act(async () => {
      await result.current.create.trigger({
        completed: false,
        id: 1,
        title: "New Integration Test Todo",
      });
    });

    expect(result.current.create.isMutating).toBe(false);
    expect(result.current.create.error).toBeNull();

    await waitFor(
      () => {
        expect(result.current.swr.data?.length).toBe(initialCount + 1);
      },
      { timeout: 2000 }
    );

    const newTodo = result.current.swr.data?.find(
      (t: Todo) => t.title === "New Integration Test Todo"
    );

    expect(newTodo).toBeDefined();

    expect(newTodo?.completed).toBe(false);
  });

  it("should handle optimistic updates with real SWR", async () => {
    let resolveCreate!: (value: Todo) => void;
    const deferredCreate = (data: Todo) =>
      new Promise<Todo>((resolve) => {
        resolveCreate = resolve;
      }).then(() => createTodo(data));

    let receivedCurrentData: Todo[] | undefined;

    const { result } = renderHookWithSWR(() => {
      const swr = useSWR(todosKey, fetchTodos);

      const create = useSWRCreate<Todo, Todo[]>(todosKey, deferredCreate, {
        optimisticUpdate: (current, newTodo) => {
          receivedCurrentData = current;
          return [
            ...(current || []),
            {
              completed: newTodo.completed,
              id: -1,
              title: newTodo.title,
            },
          ];
        },
      });

      return { create, swr };
    });

    await waitFor(() => expect(result.current.swr.data).toBeDefined());

    const initialData = result.current.swr.data ?? [];
    expect(initialData.length).toBeGreaterThan(0);

    let triggerPromise!: Promise<unknown>;
    act(() => {
      triggerPromise = result.current.create.trigger({
        completed: false,
        id: 1,
        title: "Optimistic Todo",
      });
    });

    // Verify optimistic state BEFORE the server responds, preserving existing cache items
    await waitFor(() => {
      expect(result.current.swr.data?.length).toBe(initialData.length + 1);
      expect(
        result.current.swr.data?.some(
          (t: Todo) => t.id === -1 && t.title === "Optimistic Todo"
        )
      ).toBe(true);
    });

    expect(receivedCurrentData).toEqual(initialData);

    await act(async () => {
      resolveCreate({
        completed: false,
        id: 1,
        title: "Optimistic Todo",
      });
      await triggerPromise;
    });

    await waitFor(() => {
      const syncedTodo = result.current.swr.data?.find(
        (t: Todo) => t.title === "Optimistic Todo"
      );

      expect(syncedTodo).toBeDefined();
      expect(syncedTodo?.id).toBeGreaterThan(0);
      expect(result.current.swr.data?.length).toBe(initialData.length + 1);
    });
  });

  it("should set isMutating state correctly", async () => {
    let resolveCreate!: () => void;
    const controlledCreate = (data: Todo) =>
      new Promise<void>((resolve) => {
        resolveCreate = resolve;
      }).then(() => createTodo(data));

    const { result } = renderHookWithSWR(() =>
      useSWRCreate(todosKey, controlledCreate)
    );

    expect(result.current.isMutating).toBe(false);

    let createPromise!: Promise<unknown>;
    act(() => {
      createPromise = result.current.trigger({
        completed: false,
        id: 1,
        title: "Test Todo",
      });
    });

    await waitFor(() => expect(result.current.isMutating).toBe(true));

    await act(async () => {
      resolveCreate();
      await createPromise;
    });

    expect(result.current.isMutating).toBe(false);
  });

  it("should handle errors with real SWR", async () => {
    const { result } = renderHookWithSWR(() =>
      useSWRCreate(
        todosKey,
        (_data: { title: string; completed?: boolean }) => {
          throw new Error("Network error");
        }
      )
    );

    await act(async () => {
      try {
        await result.current.trigger({
          completed: false,
          title: "Will Fail",
        });
      } catch {
        // Expected to throw
      }
    });

    expect(result.current.error).toBeTruthy();

    expect(result.current.error?.message).toContain("Network error");

    expect(result.current.isMutating).toBe(false);
  });

  it("should handle multiple creates updating same cache", async () => {
    const { result } = renderHookWithSWR(() => {
      const swr = useSWR(todosKey, fetchTodos);

      const create = useSWRCreate(todosKey, createTodo);

      return { create, swr };
    });

    await waitFor(() => expect(result.current.swr.data).toBeDefined());

    const initialCount = result.current.swr.data?.length ?? 0;

    await act(async () => {
      await result.current.create.trigger({
        completed: false,
        id: 1,
        title: "First Todo",
      });
    });

    await waitFor(() => {
      expect(result.current.swr.data?.length).toBe(initialCount + 1);
    });

    await act(async () => {
      await result.current.create.trigger({
        completed: true,
        id: 2,
        title: "Second Todo",
      });
    });

    await waitFor(() => {
      expect(result.current.swr.data?.length).toBe(initialCount + 2);
    });

    const firstTodo = result.current.swr.data?.find(
      (t: Todo) => t.title === "First Todo"
    );
    const secondTodo = result.current.swr.data?.find(
      (t: Todo) => t.title === "Second Todo"
    );

    expect(firstTodo).toBeDefined();
    expect(firstTodo?.completed).toBe(false);

    expect(secondTodo).toBeDefined();
    expect(secondTodo?.completed).toBe(true);
  });

  it("should create with existing SWR data already in cache", async () => {
    const { result } = renderHookWithSWR(() => {
      const swr = useSWR(todosKey, fetchTodos);

      const create = useSWRCreate(todosKey, createTodo);

      return { create, swr };
    });

    await waitFor(() => expect(result.current.swr.data).toBeDefined());

    const initialTodos = result.current.swr.data ?? [];
    expect(initialTodos.length).toBeGreaterThan(0);

    expect(result.current.swr.data).toEqual(initialTodos);

    await act(async () => {
      await result.current.create.trigger({
        completed: false,
        id: 999,
        title: "New Todo with Pre-populated Cache",
      });
    });

    expect(result.current.create.error).toBeNull();
    expect(result.current.create.isMutating).toBe(false);

    await waitFor(() => {
      expect(result.current.swr.data?.length).toBe(initialTodos.length + 1);
    });

    const newTodo = result.current.swr.data?.find(
      (t: Todo) => t.title === "New Todo with Pre-populated Cache"
    );

    expect(newTodo).toBeDefined();
    expect(newTodo?.id).toBeDefined();
  });
});

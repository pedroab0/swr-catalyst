import { act, waitFor } from "@testing-library/react";
import useSWR from "swr";
import { describe, expect, it } from "vitest";

import type { SWRKey } from "@/types";
import type { Todo } from "../helpers";

import { fetchTodos, renderHookWithSWR, updateTodo } from "../helpers";

import { useSWRUpdate } from "@/hooks";

describe("useSWRUpdate - Integration Tests", () => {
  const todosKey: SWRKey<Todo> = {
    data: { completed: false, id: 1, title: "" },
    id: "todos",
  };

  const updateTodoWrapper = (
    id: string | number,
    data: Partial<{ title: string; completed: boolean }>
  ) => updateTodo(Number(id), data);

  /** Finds a todo by id in the data array */
  const findTodoById = (data: Todo[] | undefined, id: number) =>
    data?.find((t: Todo) => t.id === id);

  /** Updates a todo and waits for the expected state */
  async function updateAndVerify(
    result: {
      current: {
        swr: { data?: Todo[] };
        update: {
          trigger: (id: number, data: Partial<Todo>) => Promise<unknown>;
        };
      };
    },
    todoId: number,
    updateData: Partial<Todo>,
    expectedState: { title?: string; completed?: boolean }
  ) {
    await act(async () => {
      await result.current.update.trigger(todoId, updateData);
    });

    await waitFor(() => {
      const updated = findTodoById(result.current.swr.data, todoId);
      if (expectedState.title !== undefined) {
        expect(updated?.title).toBe(expectedState.title);
      }
      if (expectedState.completed !== undefined) {
        expect(updated?.completed).toBe(expectedState.completed);
      }
    });
  }

  it("should update existing item in real SWR cache", async () => {
    const { result } = renderHookWithSWR(() => {
      const swr = useSWR(todosKey, fetchTodos);
      const update = useSWRUpdate(todosKey, updateTodoWrapper);

      return { swr, update };
    });

    await waitFor(() => expect(result.current.swr.data).toBeDefined());

    const initialData = result.current.swr.data ?? [];
    expect(initialData.length).toBeGreaterThan(0);

    const todoToUpdate = initialData[0];
    const newTitle = "Updated Title via Integration Test";

    await act(async () => {
      await result.current.update.trigger(todoToUpdate.id, {
        title: newTitle,
      });
    });

    expect(result.current.update.isMutating).toBe(false);
    expect(result.current.update.error).toBeNull();

    await waitFor(() => {
      const updatedTodo = result.current.swr.data?.find(
        (t: Todo) => t.id === todoToUpdate.id
      );
      expect(updatedTodo?.title).toBe(newTitle);
    });
  });

  it("should handle optimistic updates with server sync", async () => {
    let resolveUpdate!: () => void;
    const controlledUpdate = (
      id: string | number,
      data: Partial<{ title: string; completed: boolean }>
    ) =>
      new Promise<void>((resolve) => {
        resolveUpdate = resolve;
      }).then(() => updateTodo(Number(id), data));

    const { result } = renderHookWithSWR(() => {
      const swr = useSWR(todosKey, fetchTodos);
      const update = useSWRUpdate<Partial<Todo>, Todo[]>(
        todosKey,
        controlledUpdate,
        {
          optimisticUpdate: (current, { id, data }) =>
            (current || []).map((t) => (t.id === id ? { ...t, ...data } : t)),
        }
      );

      return { swr, update };
    });

    await waitFor(() => expect(result.current.swr.data).toBeDefined());

    const initialData = result.current.swr.data ?? [];
    const todoToUpdate = initialData[0];
    const originalCompleted = todoToUpdate.completed;

    let triggerPromise!: Promise<unknown>;
    act(() => {
      triggerPromise = result.current.update.trigger(todoToUpdate.id, {
        completed: !originalCompleted,
      });
    });

    // Verify optimistic cache update BEFORE the server responds
    await waitFor(() => {
      const optimisticTodo = result.current.swr.data?.find(
        (t: Todo) => t.id === todoToUpdate.id
      );
      expect(optimisticTodo?.completed).toBe(!originalCompleted);
      expect(result.current.swr.data?.length).toBe(initialData.length);
    });

    await act(async () => {
      resolveUpdate();
      await triggerPromise;
    });

    await waitFor(() => {
      const updatedTodo = result.current.swr.data?.find(
        (t: Todo) => t.id === todoToUpdate.id
      );
      expect(updatedTodo?.completed).toBe(!originalCompleted);
    });

    expect(result.current.update.error).toBeNull();
  });

  it("should set isMutating state correctly during update", async () => {
    let resolveUpdate!: () => void;
    const controlledUpdate = (
      id: string | number,
      data: Partial<{ title: string; completed: boolean }>
    ) =>
      new Promise<void>((resolve) => {
        resolveUpdate = resolve;
      }).then(() => updateTodo(Number(id), data));

    const { result } = renderHookWithSWR(() =>
      useSWRUpdate(todosKey, controlledUpdate)
    );

    expect(result.current.isMutating).toBe(false);

    let updatePromise!: Promise<unknown>;
    act(() => {
      updatePromise = result.current.trigger(1, {
        title: "Slow Update Test",
      });
    });

    await waitFor(() => expect(result.current.isMutating).toBe(true));

    await act(async () => {
      resolveUpdate();
      await updatePromise;
    });

    expect(result.current.isMutating).toBe(false);
  });

  it("should handle errors with real SWR", async () => {
    const failingUpdate = (
      _id: string | number,
      _data: Partial<{ title: string; completed: boolean }>
    ): Promise<Todo> => {
      throw new Error("Update failed");
    };

    const { result } = renderHookWithSWR(() =>
      useSWRUpdate(todosKey, failingUpdate)
    );

    await act(async () => {
      try {
        await result.current.trigger(1, { title: "Will Fail" });
      } catch {
        // Expected to throw
      }
    });

    expect(result.current.error).toBeTruthy();
    expect(result.current.error?.message).toContain("Update failed");
    expect(result.current.isMutating).toBe(false);
  });

  it("should handle multiple sequential updates to same item", async () => {
    const { result } = renderHookWithSWR(() => {
      const swr = useSWR(todosKey, fetchTodos);
      const update = useSWRUpdate(todosKey, updateTodoWrapper);

      return { swr, update };
    });

    await waitFor(() => expect(result.current.swr.data).toBeDefined());

    const todoToUpdate = result.current.swr.data?.[0];
    expect(todoToUpdate).toBeDefined();

    const todoId = todoToUpdate?.id as number;

    await updateAndVerify(
      result,
      todoId,
      { title: "First Update" },
      { title: "First Update" }
    );

    await updateAndVerify(
      result,
      todoId,
      { completed: true },
      { completed: true, title: "First Update" }
    );

    await updateAndVerify(
      result,
      todoId,
      { completed: false, title: "Final Update" },
      { completed: false, title: "Final Update" }
    );

    expect(result.current.update.error).toBeNull();
  });
});

import { act, waitFor } from "@testing-library/react";
import useSWR from "swr";
import { describe, expect, it } from "vitest";

import type { SWRKey } from "@/types";
import type { Todo } from "../helpers";

import { deleteTodo, fetchTodos, renderHookWithSWR } from "../helpers";

import { useSWRDelete } from "@/hooks";

describe("useSWRDelete - Integration Tests", () => {
  const todosKey: SWRKey<Todo> = {
    data: { completed: false, id: 1, title: "" },
    id: "todos",
  };

  const deleteTodoWrapper = (id: string | number) => deleteTodo(Number(id));

  it("should delete item from real SWR cache", async () => {
    const { result } = renderHookWithSWR(() => {
      const swr = useSWR(todosKey, fetchTodos);

      const del = useSWRDelete(todosKey, deleteTodoWrapper);

      return { del, swr };
    });

    await waitFor(() => expect(result.current.swr.data).toBeDefined());

    const initialData = result.current.swr.data ?? [];
    expect(initialData.length).toBeGreaterThan(0);

    const todoToDelete = initialData[0];

    await act(async () => {
      await result.current.del.trigger(todoToDelete.id);
    });

    expect(result.current.del.isMutating).toBe(false);
    expect(result.current.del.error).toBeNull();

    await waitFor(() => {
      const deletedTodo = result.current.swr.data?.find(
        (t: Todo) => t.id === todoToDelete.id
      );
      expect(deletedTodo).toBeUndefined();
    });

    expect(result.current.swr.data?.length).toBe(initialData.length - 1);
  });

  it("should handle errors with real SWR", async () => {
    const failingDelete = (_id: string | number): Promise<unknown> => {
      throw new Error("Delete failed");
    };

    const { result } = renderHookWithSWR(() =>
      useSWRDelete(todosKey, failingDelete)
    );

    await act(async () => {
      try {
        await result.current.trigger(1);
      } catch {
        // Expected to throw
      }
    });

    expect(result.current.error).toBeTruthy();
    expect(result.current.error?.message).toContain("Delete failed");
    expect(result.current.isMutating).toBe(false);
  });

  it("should handle delete non-existent item", async () => {
    const { result } = renderHookWithSWR(() => {
      const swr = useSWR(todosKey, fetchTodos);

      const del = useSWRDelete(todosKey, deleteTodoWrapper);

      return { del, swr };
    });

    await waitFor(() => expect(result.current.swr.data).toBeDefined());

    const initialData = result.current.swr.data ?? [];
    const nonExistentId = 99_999;

    await act(async () => {
      await expect(result.current.del.trigger(nonExistentId)).rejects.toThrow();
    });

    expect(result.current.del.error).toBeTruthy();
    expect(result.current.swr.data?.length).toBe(initialData.length);
  });

  it("should apply optimistic delete and rollback on error with real SWR", async () => {
    let rejectDelete!: (err: Error) => void;
    const failingDelete = () =>
      new Promise<unknown>((_resolve, reject) => {
        rejectDelete = reject;
      });

    const { result } = renderHookWithSWR(() => {
      const swr = useSWR(todosKey, fetchTodos);
      const del = useSWRDelete<Todo[]>(todosKey, failingDelete, {
        optimisticUpdate: (current, id) =>
          (current ?? []).filter((todo) => todo.id !== id),
        rollbackOnError: true,
      });

      return { del, swr };
    });

    await waitFor(() => expect(result.current.swr.data).toBeDefined());

    const initialData = result.current.swr.data ?? [];
    const targetTodo = initialData[0];

    let deletePromise!: Promise<unknown>;
    act(() => {
      deletePromise = result.current.del.trigger(targetTodo.id);
    });

    // Item removed optimistically before server fails
    await waitFor(() => {
      expect(result.current.swr.data?.length).toBe(initialData.length - 1);
      expect(
        result.current.swr.data?.some((t: Todo) => t.id === targetTodo.id)
      ).toBe(false);
    });

    await act(async () => {
      rejectDelete(new Error("Delete failed on server"));
      await expect(deletePromise).rejects.toThrow("Delete failed on server");
    });

    // Rollback restores original list
    await waitFor(() => {
      expect(result.current.swr.data).toEqual(initialData);
    });
    expect(result.current.del.error?.message).toContain(
      "Delete failed on server"
    );
  });

  it("should set isMutating state correctly during delete", async () => {
    let resolveDelete!: () => void;
    const controlledDelete = (id: string | number) =>
      new Promise<void>((resolve) => {
        resolveDelete = resolve;
      }).then(() => deleteTodo(Number(id)));

    const { result } = renderHookWithSWR(() =>
      useSWRDelete(todosKey, controlledDelete)
    );

    expect(result.current.isMutating).toBe(false);

    let deletePromise!: Promise<unknown>;
    act(() => {
      deletePromise = result.current.trigger(1);
    });

    await waitFor(() => expect(result.current.isMutating).toBe(true));

    await act(async () => {
      resolveDelete();
      await deletePromise;
    });

    expect(result.current.isMutating).toBe(false);
  });

  it("should handle multiple deletes in sequence", async () => {
    const { result } = renderHookWithSWR(() => {
      const swr = useSWR(todosKey, fetchTodos);

      const del = useSWRDelete(todosKey, deleteTodoWrapper);

      return { del, swr };
    });

    await waitFor(() => expect(result.current.swr.data).toBeDefined());

    const initialData = result.current.swr.data ?? [];
    expect(initialData.length).toBeGreaterThanOrEqual(2);

    const firstTodo = initialData[0];
    const secondTodo = initialData[1];

    await act(async () => {
      await result.current.del.trigger(firstTodo.id);
    });

    await waitFor(() => {
      expect(result.current.swr.data?.length).toBe(initialData.length - 1);

      const deleted = result.current.swr.data?.find(
        (t: Todo) => t.id === firstTodo.id
      );

      expect(deleted).toBeUndefined();
    });

    await act(async () => {
      await result.current.del.trigger(secondTodo.id);
    });

    await waitFor(() => {
      expect(result.current.swr.data?.length).toBe(initialData.length - 2);

      const deleted = result.current.swr.data?.find(
        (t: Todo) => t.id === secondTodo.id
      );

      expect(deleted).toBeUndefined();
    });

    expect(result.current.del.error).toBeNull();
  });
});

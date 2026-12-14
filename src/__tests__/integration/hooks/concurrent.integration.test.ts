import { act, waitFor } from "@testing-library/react";
import useSWR, { useSWRConfig } from "swr";
import { describe, expect, it } from "vitest";

import type { SWRKey } from "@/types";
import type { Todo } from "../helpers";

import { mutateByGroup, mutateById, resetCache } from "@/utils";
import {
  createTodo,
  deleteTodo,
  fetchTodos,
  renderHookWithSWR,
  updateTodo,
} from "../helpers";

import { useSWRCreate, useSWRDelete, useSWRUpdate } from "@/hooks";

describe("Concurrent Scenarios - Integration Tests", () => {
  const todosKey: SWRKey<Todo> = {
    data: { completed: false, id: 1, title: "" },
    id: "todos",
  };

  const updateTodoWrapper = (
    id: string | number,
    data: Partial<{ title: string; completed: boolean }>
  ) => updateTodo(Number(id), data);

  const deleteTodoWrapper = (id: string | number) => deleteTodo(Number(id));

  /** Finds a todo by title in the data array */
  const findTodoByTitle = (data: Todo[] | undefined, title: string) =>
    data?.find((t: Todo) => t.title === title);

  /** Finds a todo by id in the data array */
  const findTodoById = (data: Todo[] | undefined, id: number) =>
    data?.find((t: Todo) => t.id === id);

  /** Creates a todo and waits for it to appear in the cache */
  async function createAndWaitForTodo(
    result: {
      current: {
        swr: { data?: Todo[] };
        create: { trigger: (data: Todo) => Promise<unknown> };
      };
    },
    todoData: Todo,
    expectedLength: number
  ) {
    await act(async () => {
      await result.current.create.trigger(todoData);
    });

    await waitFor(() => {
      expect(result.current.swr.data?.length).toBe(expectedLength);
    });

    return findTodoByTitle(result.current.swr.data, todoData.title);
  }

  /** Asserts that a todo has the expected properties */
  function assertTodoProperties(
    todo: Todo | undefined,
    expected: { title?: string; completed?: boolean }
  ) {
    if (expected.title !== undefined) {
      expect(todo?.title).toBe(expected.title);
    }
    if (expected.completed !== undefined) {
      expect(todo?.completed).toBe(expected.completed);
    }
  }

  it("should handle multiple hooks using same cache key", async () => {
    const { result } = renderHookWithSWR(() => {
      const swr1 = useSWR(todosKey, fetchTodos);
      const swr2 = useSWR(todosKey, fetchTodos);
      const create = useSWRCreate(todosKey, createTodo);

      return { create, swr1, swr2 };
    });

    await waitFor(() => {
      expect(result.current.swr1.data).toBeDefined();
      expect(result.current.swr2.data).toBeDefined();
    });

    expect(result.current.swr1.data).toEqual(result.current.swr2.data);

    const initialLength = result.current.swr1.data?.length ?? 0;

    await act(async () => {
      await result.current.create.trigger({
        completed: false,
        id: 1,
        title: "Shared Cache Test",
      });
    });

    await waitFor(() => {
      expect(result.current.swr1.data?.length).toBe(initialLength + 1);
      expect(result.current.swr2.data?.length).toBe(initialLength + 1);
    });

    expect(result.current.swr1.data).toEqual(result.current.swr2.data);
  });

  it("should handle create and update on same cache", async () => {
    const { result } = renderHookWithSWR(() => {
      const swr = useSWR(todosKey, fetchTodos);
      const create = useSWRCreate(todosKey, createTodo);
      const update = useSWRUpdate(todosKey, updateTodoWrapper);

      return { create, swr, update };
    });

    await waitFor(() => expect(result.current.swr.data).toBeDefined());

    const initialLength = result.current.swr.data?.length ?? 0;
    const todoData = { completed: false, id: 1, title: "New Todo for Update" };

    const createdTodo = await createAndWaitForTodo(
      result,
      todoData,
      initialLength + 1
    );
    expect(createdTodo).toBeDefined();

    await act(async () => {
      await result.current.update.trigger(createdTodo?.id as number, {
        completed: true,
        title: "Updated Todo",
      });
    });

    await waitFor(() => {
      const updatedTodo = findTodoById(
        result.current.swr.data,
        createdTodo?.id as number
      );
      assertTodoProperties(updatedTodo, {
        completed: true,
        title: "Updated Todo",
      });
    });
  });

  it("should handle create and delete on same cache", async () => {
    const { result } = renderHookWithSWR(() => {
      const swr = useSWR(todosKey, fetchTodos);
      const create = useSWRCreate(todosKey, createTodo);
      const del = useSWRDelete(todosKey, deleteTodoWrapper);

      return { create, del, swr };
    });

    await waitFor(() => expect(result.current.swr.data).toBeDefined());

    const initialLength = result.current.swr.data?.length ?? 0;
    const todoData = { completed: false, id: 1, title: "Todo to Delete" };

    const createdTodo = await createAndWaitForTodo(
      result,
      todoData,
      initialLength + 1
    );
    expect(createdTodo).toBeDefined();

    await act(async () => {
      await result.current.del.trigger(createdTodo?.id as number);
    });

    await waitFor(() => {
      expect(result.current.swr.data?.length).toBe(initialLength);
      expect(
        findTodoById(result.current.swr.data, createdTodo?.id as number)
      ).toBeUndefined();
    });
  });

  it("should handle all CRUD operations sequentially", async () => {
    const { result } = renderHookWithSWR(() => {
      const swr = useSWR(todosKey, fetchTodos);
      const create = useSWRCreate(todosKey, createTodo);
      const update = useSWRUpdate(todosKey, updateTodoWrapper);
      const del = useSWRDelete(todosKey, deleteTodoWrapper);

      return { create, del, swr, update };
    });

    await waitFor(() => expect(result.current.swr.data).toBeDefined());

    const initialLength = result.current.swr.data?.length ?? 0;
    const todoData = { completed: false, id: 1, title: "CRUD Test Todo" };

    const createdTodo = await createAndWaitForTodo(
      result,
      todoData,
      initialLength + 1
    );
    expect(createdTodo).toBeDefined();

    await act(async () => {
      await result.current.update.trigger(createdTodo?.id as number, {
        completed: true,
        title: "Updated CRUD Todo",
      });
    });

    await waitFor(() => {
      const updated = findTodoById(
        result.current.swr.data,
        createdTodo?.id as number
      );
      assertTodoProperties(updated, {
        completed: true,
        title: "Updated CRUD Todo",
      });
    });

    await act(async () => {
      await result.current.del.trigger(createdTodo?.id as number);
    });

    await waitFor(() => {
      expect(result.current.swr.data?.length).toBe(initialLength);
      expect(
        findTodoById(result.current.swr.data, createdTodo?.id as number)
      ).toBeUndefined();
    });

    expect(result.current.create.error).toBeNull();
    expect(result.current.update.error).toBeNull();
    expect(result.current.del.error).toBeNull();
  });

  it("should maintain cache consistency after revalidation", async () => {
    const { result } = renderHookWithSWR(() => {
      const swr = useSWR(todosKey, fetchTodos);
      const create = useSWRCreate(todosKey, createTodo);

      return { create, swr };
    });

    await waitFor(() => expect(result.current.swr.data).toBeDefined());

    const initialData = result.current.swr.data ?? [];

    await act(async () => {
      await result.current.create.trigger({
        completed: false,
        id: 1,
        title: "Consistency Test 1",
      });
    });

    await act(async () => {
      await result.current.create.trigger({
        completed: true,
        id: 2,
        title: "Consistency Test 2",
      });
    });

    await waitFor(() => {
      expect(result.current.swr.data?.length).toBe(initialData.length + 2);
    });

    await act(async () => {
      await result.current.swr.mutate();
    });

    await waitFor(() => {
      const todo1 = result.current.swr.data?.find(
        (t: Todo) => t.title === "Consistency Test 1"
      );
      const todo2 = result.current.swr.data?.find(
        (t: Todo) => t.title === "Consistency Test 2"
      );
      expect(todo1).toBeDefined();
      expect(todo2).toBeDefined();
    });
  });

  it("should keep isMutating true until all concurrent mutations finish", async () => {
    let resolveFirst!: (todo: Todo) => void;
    let resolveSecond!: (todo: Todo) => void;
    let callIdx = 0;

    const controlledCreate = (data: Todo) => {
      callIdx += 1;
      const currentCall = callIdx;
      return new Promise<Todo>((resolve) => {
        if (currentCall === 1) {
          resolveFirst = resolve;
        } else {
          resolveSecond = resolve;
        }
      }).then(() => createTodo(data));
    };

    const { result } = renderHookWithSWR(() =>
      useSWRCreate<Todo, Todo[]>(todosKey, controlledCreate)
    );

    let p1!: Promise<unknown>;
    let p2!: Promise<unknown>;

    act(() => {
      p1 = result.current.trigger({ completed: false, id: 1, title: "Slow 1" });
      p2 = result.current.trigger({ completed: false, id: 2, title: "Fast 2" });
    });

    await waitFor(() => expect(result.current.isMutating).toBe(true));

    await act(async () => {
      resolveSecond({ completed: false, id: 2, title: "Fast 2" });
      await p2;
    });

    // First mutation is still in flight
    expect(result.current.isMutating).toBe(true);

    await act(async () => {
      resolveFirst({ completed: false, id: 1, title: "Slow 1" });
      await p1;
    });

    expect(result.current.isMutating).toBe(false);
  });

  it("should not clobber a concurrent mutation when another fails and rolls back", async () => {
    let rejectFirst!: (reason?: unknown) => void;
    let resolveSecond!: () => void;
    let callIdx = 0;

    const controlledCreate = (data: Todo) => {
      callIdx += 1;
      const currentCall = callIdx;
      if (currentCall === 1) {
        return new Promise<Todo>((_resolve, reject) => {
          rejectFirst = reject;
        });
      }
      return new Promise<void>((resolve) => {
        resolveSecond = resolve;
      }).then(() => createTodo(data));
    };

    const { result } = renderHookWithSWR(() => {
      const swr = useSWR(todosKey, fetchTodos);
      const create = useSWRCreate<Todo, Todo[]>(todosKey, controlledCreate, {
        optimisticUpdate: (current, item) => [
          ...(current ?? []),
          { ...item, id: -Date.now() - Math.random() },
        ],
        rollbackOnError: true,
      });

      return { create, swr };
    });

    await waitFor(() => expect(result.current.swr.data).toBeDefined());
    const initialCount = result.current.swr.data?.length ?? 0;

    let p1!: Promise<unknown>;
    let p2!: Promise<unknown>;

    act(() => {
      p1 = result.current.create.trigger({
        completed: false,
        id: 1,
        title: "Failing Concurrent",
      });
      p2 = result.current.create.trigger({
        completed: false,
        id: 2,
        title: "Succeeding Concurrent",
      });
    });

    await waitFor(() => {
      expect(rejectFirst).toBeTypeOf("function");
      expect(resolveSecond).toBeTypeOf("function");
    });

    await act(async () => {
      resolveSecond();
      await p2;
    });

    await act(async () => {
      rejectFirst(new Error("First failed"));
      await expect(p1).rejects.toThrow("First failed");
    });

    await waitFor(() => {
      expect(result.current.swr.data?.length).toBe(initialCount + 1);
      expect(
        result.current.swr.data?.some(
          (t: Todo) => t.title === "Succeeding Concurrent"
        )
      ).toBe(true);
      expect(
        result.current.swr.data?.some(
          (t: Todo) => t.title === "Failing Concurrent"
        )
      ).toBe(false);
    });
  });

  it("should support scoped mutate in mutateById, mutateByGroup, and resetCache", async () => {
    const scopedKey: SWRKey<string> = {
      data: "/api/todos",
      group: "scoped-group",
      id: "scoped-todos",
    };

    const { result } = renderHookWithSWR(() => {
      const swr = useSWR<Todo[]>(scopedKey, fetchTodos);
      const { mutate } = useSWRConfig();

      return { mutate, swr };
    });

    await waitFor(() => expect(result.current.swr.data).toBeDefined());

    await act(async () => {
      await mutateById(
        "scoped-todos",
        [{ completed: true, id: 77, title: "By ID" }],
        undefined,
        result.current.mutate
      );
    });
    expect(result.current.swr.data?.[0]?.title).toBe("By ID");

    await act(async () => {
      await mutateByGroup(
        "scoped-group",
        [{ completed: false, id: 88, title: "By Group" }],
        undefined,
        result.current.mutate
      );
    });
    expect(result.current.swr.data?.[0]?.title).toBe("By Group");

    await act(async () => {
      await resetCache(undefined, result.current.mutate);
    });
    expect(result.current.swr.data).toBeUndefined();
  });
});

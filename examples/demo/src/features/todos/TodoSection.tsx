import {
  createTodoApi,
  deleteTodoApi,
  fetchTodos,
  fetchTodosSummary,
  updateTodoApi,
} from "@demo/api/fetchers";
import { useTrackedAction } from "@demo/hooks/useTrackedAction";
import { todosKey, todosSummaryKey } from "@demo/keys";
import type { AppEventInput, Todo, TodoInput, TodoUpdate } from "@demo/types";
import { getDemoErrorMessage } from "@demo/utils/formatError";
import { type SyntheticEvent, useEffect, useRef, useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { to, useSWRCreate, useSWRDelete, useSWRUpdate } from "swr-catalyst";

type TodoSectionProps = {
  onActionEvent: (event: AppEventInput) => void;
  onMutationError: (error: unknown) => void;
};

export function TodoSection({
  onActionEvent,
  onMutationError,
}: TodoSectionProps) {
  const [newTitle, setNewTitle] = useState("");
  const [editingTodoId, setEditingTodoId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [activeUpdateTodoId, setActiveUpdateTodoId] = useState<number | null>(
    null
  );
  const [activeDeleteTodoId, setActiveDeleteTodoId] = useState<number | null>(
    null
  );
  const [lastAction, setLastAction] = useState("No hook action executed yet.");
  const [latestMutationError, setLatestMutationError] = useState<unknown>(null);

  const optimisticIdRef = useRef(0);
  const { mutate } = useSWRConfig();

  const {
    data: todos = [],
    isLoading,
    error: fetchError,
  } = useSWR<Todo[]>(todosKey, fetchTodos);

  const todosRef = useRef(todos);
  useEffect(() => {
    todosRef.current = todos;
  });

  const createMutation = useSWRCreate<TodoInput, Todo[]>(
    todosKey,
    createTodoApi,
    {
      optimisticUpdate: (currentTodos, input) => {
        optimisticIdRef.current -= 1;
        return [
          ...(currentTodos ?? []),
          {
            completed: Boolean(input.completed),
            id: optimisticIdRef.current,
            optimistic: true,
            title: input.title,
          },
        ];
      },
      rollbackOnError: true,
    }
  );

  const updateMutation = useSWRUpdate<TodoUpdate, Todo[]>(
    todosKey,
    updateTodoApi,
    {
      optimisticUpdate: (currentTodos, payload) =>
        (currentTodos ?? []).map((todo) =>
          todo.id === payload.id ? { ...todo, ...payload.data } : todo
        ),
      rollbackOnError: true,
    }
  );

  const deleteMutation = useSWRDelete<Todo[]>(todosKey, deleteTodoApi, {
    optimisticUpdate: (currentTodos, id) =>
      (currentTodos ?? []).filter((todo) => todo.id !== id),
    rollbackOnError: true,
  });

  const runTrackedHookAction = useTrackedAction({
    category: "hooks",
    onActionEvent,
    onErrorStatus: (message, action) => {
      setLastAction(`${action} failed: ${message}`);
    },
    onMutationError: (error) => {
      setLatestMutationError(error);
      onMutationError(error);
    },
    onSuccessStatus: () => {
      setLatestMutationError(null);
    },
  });

  async function syncSummaryCache() {
    const [summaryResult, summaryError] = await to(fetchTodosSummary());
    if (summaryError !== null) {
      throw summaryError;
    }

    await mutate(todosSummaryKey, summaryResult, { revalidate: false });
  }

  async function createTodoFromTitle(title: string, clearInput = false) {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      return;
    }

    const created = await runTrackedHookAction({
      action: "Create todo",
      execute: async () => {
        const createdTodo = await createMutation.trigger({
          completed: false,
          title: trimmedTitle,
        });
        await syncSummaryCache();
        if (clearInput) {
          setNewTitle((current) =>
            current.trim() === trimmedTitle ? "" : current
          );
        }
        return createdTodo;
      },
      payloadSummary: `title=${JSON.stringify(trimmedTitle)}`,
      replayAction: async () => {
        await createTodoFromTitleRef.current(trimmedTitle, false);
      },
      replayable: true,
      resultSummary: () => `Created title=${JSON.stringify(trimmedTitle)}.`,
    });

    if (created) {
      setLastAction(`Created "${trimmedTitle}".`);
    }
  }

  async function toggleTodoById(todoId: number) {
    const currentTodo = todosRef.current.find((item) => item.id === todoId);
    if (!currentTodo) {
      return;
    }

    const nextCompleted = !currentTodo.completed;
    setActiveUpdateTodoId(todoId);

    try {
      const updated = await runTrackedHookAction({
        action: "Toggle todo",
        execute: async () => {
          const updatedTodo = await updateMutation.trigger(todoId, {
            completed: nextCompleted,
          });
          await syncSummaryCache();
          return updatedTodo;
        },
        payloadSummary: `id=${todoId}, completed=${String(nextCompleted)}`,
        replayAction: async () => {
          await toggleTodoByIdRef.current(todoId);
        },
        replayable: true,
        resultSummary: () =>
          `Todo ${todoId} completed toggled to ${String(nextCompleted)}.`,
      });

      if (updated) {
        setLastAction(`Toggled "${currentTodo.title}".`);
      }
    } finally {
      setActiveUpdateTodoId((current) => (current === todoId ? null : current));
    }
  }

  const createTodoFromTitleRef = useRef(createTodoFromTitle);
  const toggleTodoByIdRef = useRef(toggleTodoById);
  useEffect(() => {
    createTodoFromTitleRef.current = createTodoFromTitle;
    toggleTodoByIdRef.current = toggleTodoById;
  });

  function startRename(todo: Todo) {
    setEditingTodoId(todo.id);
    setEditingTitle(todo.title);
  }

  function cancelRename() {
    setEditingTodoId(null);
    setEditingTitle("");
  }

  async function saveRename(todo: Todo) {
    const nextTitle = editingTitle.trim();
    if (!nextTitle || nextTitle === todo.title) {
      cancelRename();
      return;
    }

    setActiveUpdateTodoId(todo.id);

    try {
      const updated = await runTrackedHookAction({
        action: "Rename todo",
        execute: async () => {
          const updatedTodo = await updateMutation.trigger(todo.id, {
            title: nextTitle,
          });
          await syncSummaryCache();
          return updatedTodo;
        },
        payloadSummary: `id=${todo.id}, title=${JSON.stringify(nextTitle)}`,
        resultSummary: () =>
          `Todo ${todo.id} renamed to ${JSON.stringify(nextTitle)}.`,
      });

      if (updated) {
        cancelRename();
        setLastAction(`Renamed item to "${nextTitle}".`);
      }
    } finally {
      setActiveUpdateTodoId((current) =>
        current === todo.id ? null : current
      );
    }
  }

  async function deleteTodoById(id: number) {
    setActiveDeleteTodoId(id);

    try {
      const deleted = await runTrackedHookAction({
        action: "Delete todo",
        execute: async () => {
          const deletedResult = await deleteMutation.trigger(id);
          await syncSummaryCache();
          return deletedResult;
        },
        payloadSummary: `id=${id}`,
        resultSummary: () => `Deleted id=${id}`,
      });

      if (deleted) {
        setLastAction(`Deleted item #${id}.`);
      }
    } finally {
      setActiveDeleteTodoId((current) => (current === id ? null : current));
    }
  }

  async function handleCreate(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    await createTodoFromTitle(newTitle, true);
  }

  return (
    <section className="panel">
      <h2>Hooks Demo: useSWRCreate / useSWRUpdate / useSWRDelete</h2>
      <p className="muted">
        In-screen guide: create a todo, rename it, toggle completion, then
        delete it. Increase delay to visualize optimistic and loading states.
      </p>
      <ul className="commentList">
        <li>
          Uses <code>to()</code> to capture tuple-style fetch refresh results.
        </li>
        <li>
          Optimistic entries are marked with <code>(optimistic)</code>.
        </li>
        <li>Each action emits timeline metadata and cache diff details.</li>
        <li>{lastAction}</li>
      </ul>

      <dl className="detailsList compact">
        <div>
          <dt>create isMutating</dt>
          <dd>{createMutation.isMutating ? "true" : "false"}</dd>
        </div>
        <div>
          <dt>update isMutating</dt>
          <dd>{updateMutation.isMutating ? "true" : "false"}</dd>
        </div>
        <div>
          <dt>delete isMutating</dt>
          <dd>{deleteMutation.isMutating ? "true" : "false"}</dd>
        </div>
      </dl>

      <form className="row" onSubmit={handleCreate}>
        <input
          onChange={(event) => setNewTitle(event.target.value)}
          placeholder="Create a todo"
          value={newTitle}
        />
        <button disabled={createMutation.isMutating} type="submit">
          {createMutation.isMutating ? "Creating..." : "Create"}
        </button>
      </form>

      {isLoading ? <p className="muted">Loading todos...</p> : null}
      {fetchError ? (
        <p className="error">Fetch error: {getDemoErrorMessage(fetchError)}</p>
      ) : null}
      {latestMutationError ? (
        <p className="error">
          Mutation error: {getDemoErrorMessage(latestMutationError)}
        </p>
      ) : null}

      <ul className="todoList">
        {todos.map((todo) => {
          const isUpdatingThisTodo =
            updateMutation.isMutating && activeUpdateTodoId === todo.id;
          const isDeletingThisTodo =
            deleteMutation.isMutating && activeDeleteTodoId === todo.id;

          return (
            <li className={todo.optimistic ? "optimistic" : ""} key={todo.id}>
              <label className="todoLabel">
                <input
                  checked={todo.completed}
                  disabled={
                    updateMutation.isMutating || deleteMutation.isMutating
                  }
                  onChange={async () => {
                    await toggleTodoById(todo.id);
                  }}
                  type="checkbox"
                />
                <span>
                  {todo.title}
                  {todo.optimistic ? " (optimistic)" : ""}
                </span>
              </label>

              <div className="row">
                {isUpdatingThisTodo ? (
                  <span className="badge">Saving...</span>
                ) : null}
                {isDeletingThisTodo ? (
                  <span className="badge">Deleting...</span>
                ) : null}

                {editingTodoId === todo.id ? (
                  <>
                    <input
                      aria-label="Rename todo title"
                      disabled={updateMutation.isMutating}
                      onChange={(event) => setEditingTitle(event.target.value)}
                      value={editingTitle}
                    />
                    <button
                      disabled={updateMutation.isMutating}
                      onClick={async () => {
                        await saveRename(todo);
                      }}
                      type="button"
                    >
                      Save
                    </button>
                    <button
                      disabled={updateMutation.isMutating}
                      onClick={cancelRename}
                      type="button"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      disabled={
                        updateMutation.isMutating || deleteMutation.isMutating
                      }
                      onClick={() => startRename(todo)}
                      type="button"
                    >
                      Rename
                    </button>
                    <button
                      className="danger"
                      disabled={
                        deleteMutation.isMutating || updateMutation.isMutating
                      }
                      onClick={async () => {
                        await deleteTodoById(todo.id);
                      }}
                      type="button"
                    >
                      {isDeletingThisTodo ? "Deleting..." : "Delete"}
                    </button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

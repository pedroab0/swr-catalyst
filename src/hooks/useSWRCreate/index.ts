import { useCallback, useEffect, useRef } from "react";

import type { MutationError } from "@/errors";
import type { MutateOptions, SWRKey } from "@/types";
import type { CreateFunction } from "./types";

import { useSWRMutationBase } from "../shared";

/**
 * A hook for creating new data with SWR cache management and optimistic updates.
 *
 * @template TData - The type of data being created (e.g., `{ title: string }` for a new todo)
 * @template TCache - The type of the cached data (e.g., `Todo[]` for a list of todos)
 * @template TError - The type of error that might be thrown (defaults to `MutationError`)
 * @template TResult - The type returned by `createFunction` (inferred automatically)
 *
 * @param key - The structured SWR cache key to revalidate after creation.
 *   Must be an object with `id`, optional `group`, and `data` properties, or `null`.
 *   **Important:** The `key` object should have a stable reference (use `useMemo` if creating inline).
 *   The `data` property should be a primitive value (string, number) or a stable reference.
 *   Example: `{ id: 'todos', group: 'lists', data: '/api/todos' }`
 *
 * @param createFunction - The async function that performs the API call.
 *   Should accept the new data and return the created item from the server.
 *   Example: `async (newTodo) => api.post('/todos', newTodo)`
 *
 * @param options - Optional configuration:
 *   - `optimisticUpdate`: Function to update cache immediately before API call completes.
 *     Receives `(currentData, newData)` and should return the optimistically updated cache.
 *     Example: `(todos, newTodo) => [...todos, { ...newTodo, id: 'temp-id' }]`
 *   - `rollbackOnError`: Whether to revert optimistic update if API fails (default: `true`)
 *
 * @returns An object containing:
 *   - `trigger`: Async function to call when creating data. Returns the created data from server.
 *   - `isMutating`: Boolean indicating if mutation is in progress (useful for loading states)
 *   - `error`: Error object if mutation failed, otherwise `null`
 *
 * @example
 * // Basic usage with structured key
 * const { trigger, isMutating, error } = useSWRCreate(
 *   { id: 'todos', group: 'lists', data: '/api/todos' },
 *   async (newTodo) => api.post('/todos', newTodo)
 * );
 *
 * await trigger({ title: 'Buy milk' });
 *
 * @example
 * // With optimistic updates
 * const { trigger, isMutating } = useSWRCreate(
 *   { id: 'todos', data: '/api/todos' },
 *   createTodoAPI,
 *   {
 *     optimisticUpdate: (todos, newTodo) => [
 *       ...todos,
 *       { ...newTodo, id: 'temp-' + Date.now() }
 *     ],
 *     rollbackOnError: true
 *   }
 * );
 *
 * // UI updates immediately, then syncs with server
 * await trigger({ title: 'New task', completed: false });
 *
 * @example
 * // With error handling
 * const { trigger, error } = useSWRCreate(
 *   { id: 'todos', data: '/api/todos' },
 *   createTodoAPI
 * );
 *
 * try {
 *   const created = await trigger({ title: 'New todo' });
 *   console.log('Created with ID:', created.id);
 * } catch (err) {
 *   console.error('Failed to create:', err);
 * }
 *
 * // Or use the error state
 * if (error) {
 *   return <div>Error: {error.message}</div>;
 * }
 *
 * @example
 * // Using with group for batch cache operations
 * const { trigger } = useSWRCreate(
 *   { id: 'user-todos', group: 'user-data', data: '/api/user/todos' },
 *   createTodoAPI
 * );
 *
 * // Later, you can use mutateByGroup('user-data') to revalidate all related caches
 */
export function useSWRCreate<
  TData = unknown,
  TCache = unknown,
  TError = MutationError,
  TResult = unknown,
>(
  key: SWRKey,
  createFunction: CreateFunction<TData, TResult>,
  options: MutateOptions<TCache, TData> = {}
) {
  const { error, execute, isMutating } = useSWRMutationBase<
    TData,
    TCache,
    TError
  >("create", key, options);

  const createFnRef = useRef(createFunction);

  useEffect(() => {
    createFnRef.current = createFunction;
  });

  const trigger = useCallback(
    (data: TData) =>
      execute({
        additionalContext: { data },
        mutationFn: () => createFnRef.current(data),
        optimisticPayload: data,
      }),
    [execute]
  );

  return {
    error,
    isMutating,
    trigger,
  };
}

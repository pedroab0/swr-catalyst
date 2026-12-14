import { useCallback, useEffect, useRef, useState } from "react";
import type { ScopedMutator } from "swr";
import { useSWRConfig } from "swr";

import type { MutationError, MutationOperation } from "@/errors";
import type { MutateOptions, SWRKey } from "@/types";

import { swrMutate } from "@/utils";
import {
  applyOptimisticUpdate,
  createMutationError,
  rollbackOptimisticUpdate,
} from "../helpers";

import { useStableKey } from "../../useStableKey";

type ExecuteParams<TOptimisticPayload, TResult> = {
  additionalContext?: { data?: unknown; id?: string | number };
  mutationFn: () => Promise<TResult>;
  optimisticPayload: TOptimisticPayload;
};

/**
 * Reverts an optimistic cache write after a mutation failure.
 *
 * Restores the captured `originalData` directly when this mutation is the only
 * active and latest optimistic write; otherwise triggers a revalidation so
 * concurrent mutations are not overwritten by a stale snapshot.
 *
 * @param params - Rollback parameters including concurrency check, mutator, key, and snapshot
 */
async function revertOptimisticCache(params: {
  isSoleLatestMutation: boolean;
  mutate: ScopedMutator;
  originalData: unknown;
  stableKey: SWRKey;
}): Promise<void> {
  if (params.isSoleLatestMutation) {
    await rollbackOptimisticUpdate(
      params.mutate,
      params.stableKey,
      params.originalData
    );
    return;
  }

  // Refetch runs in the background; SWR reports its errors through `useSWR`.
  swrMutate(params.mutate, params.stableKey);
}

/**
 * Internal shared base hook powering `useSWRCreate`, `useSWRUpdate`, and `useSWRDelete`.
 *
 * Handles:
 * - Concurrent in-flight mutation counting for `isMutating`
 * - Optimistic cache updates and concurrency-aware rollback
 * - Background revalidation after server success, even if the component unmounts:
 *   `execute` does not wait for the refetch, and a failed refetch does not reject it
 * - Stable `execute` reference via callback refs
 *
 * @template TOptimisticPayload - Payload forwarded to `options.optimisticUpdate`
 * @template TCache - Type of the cached SWR value for `key`
 * @template TError - Error state type returned by the hook
 *
 * @param operation - Mutation kind (`"create" | "update" | "delete"`) used in error context
 * @param key - Structured SWR key to update and revalidate, or `null`
 * @param options - Optimistic update and rollback configuration
 * @returns Shared `{ error, execute, isMutating }` primitives for public mutation hooks
 */
export function useSWRMutationBase<
  TOptimisticPayload,
  TCache = unknown,
  TError = MutationError,
>(
  operation: MutationOperation,
  key: SWRKey,
  options: MutateOptions<TCache, TOptimisticPayload> = {}
) {
  const { cache, mutate } = useSWRConfig();
  const { optimisticUpdate, rollbackOnError = true } = options;

  const [isMutating, setIsMutating] = useState(false);
  const [error, setError] = useState<TError | null>(null);

  const isMountedRef = useRef(true);
  const inFlightCountRef = useRef(0);
  const optimisticSeqRef = useRef(0);
  const optionsRef = useRef({ optimisticUpdate, rollbackOnError });

  const stableKey = useStableKey(key);

  useEffect(() => {
    optionsRef.current = { optimisticUpdate, rollbackOnError };
  });

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const runMutationWithRollback = useCallback(
    async <TResult>({
      additionalContext,
      mutationFn,
      optimisticPayload,
    }: ExecuteParams<TOptimisticPayload, TResult>): Promise<TResult> => {
      const {
        optimisticUpdate: currentOptimisticUpdate,
        rollbackOnError: currentRollbackOnError,
      } = optionsRef.current;

      let originalData: TCache | undefined;
      let didApplyOptimisticUpdate = false;
      let myOptimisticSeq = 0;

      try {
        if (currentOptimisticUpdate && stableKey) {
          optimisticSeqRef.current += 1;
          myOptimisticSeq = optimisticSeqRef.current;
          originalData = await applyOptimisticUpdate(cache, mutate, stableKey, {
            data: optimisticPayload,
            optimisticUpdateFn: currentOptimisticUpdate,
          });
          didApplyOptimisticUpdate = true;
        }

        return await mutationFn();
      } catch (err) {
        if (currentRollbackOnError && didApplyOptimisticUpdate && stableKey) {
          await revertOptimisticCache({
            isSoleLatestMutation:
              inFlightCountRef.current === 1 &&
              optimisticSeqRef.current === myOptimisticSeq,
            mutate,
            originalData,
            stableKey,
          });
        }

        const mutationError = createMutationError(
          operation,
          stableKey,
          err,
          additionalContext
        );

        if (isMountedRef.current) {
          setError(mutationError as TError);
        }

        throw mutationError;
      }
    },
    [cache, mutate, operation, stableKey]
  );

  const execute = useCallback(
    async <TResult>(
      params: ExecuteParams<TOptimisticPayload, TResult>
    ): Promise<TResult | undefined> => {
      if (!isMountedRef.current) {
        return;
      }

      inFlightCountRef.current += 1;
      setIsMutating(true);
      setError(null);

      try {
        const result = await runMutationWithRollback(params);

        if (stableKey) {
          // Refetch runs in the background: the write already succeeded.
          swrMutate(mutate, stableKey);
        }

        return result;
      } finally {
        inFlightCountRef.current = Math.max(0, inFlightCountRef.current - 1);
        if (isMountedRef.current && inFlightCountRef.current === 0) {
          setIsMutating(false);
        }
      }
    },
    [mutate, runMutationWithRollback, stableKey]
  );

  return {
    error,
    execute,
    isMutating,
  };
}

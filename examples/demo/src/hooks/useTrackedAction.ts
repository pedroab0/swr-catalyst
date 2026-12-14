import { useCacheSnapshots } from "@demo/features/cache/useCacheSnapshots";
import type { AppEventInput, DemoEventCategory } from "@demo/types";
import { getDemoErrorMessage } from "@demo/utils/formatError";
import { useCallback, useEffect, useRef } from "react";

type UseTrackedActionOptions = {
  category: DemoEventCategory;
  onActionEvent: (event: AppEventInput) => void;
  onMutationError: (error: unknown) => void;
  onErrorStatus?: (message: string, action: string) => void;
  onSuccessStatus?: (message: string, action: string) => void;
};

type TrackedActionParams<TResult> = {
  action: string;
  payloadSummary?: string;
  execute: () => Promise<TResult>;
  resultSummary: (result: TResult) => string;
  replayable?: boolean;
  replayAction?: () => Promise<void>;
};

export function useTrackedAction(options: UseTrackedActionOptions) {
  const { takeSnapshot, createDiff } = useCacheSnapshots();
  const optionsRef = useRef(options);

  useEffect(() => {
    optionsRef.current = options;
  });

  return useCallback(
    async <TResult>(params: TrackedActionParams<TResult>) => {
      const {
        category,
        onActionEvent,
        onErrorStatus,
        onMutationError,
        onSuccessStatus,
      } = optionsRef.current;

      const before = takeSnapshot();

      try {
        const result = await params.execute();
        const after = takeSnapshot();
        const message = params.resultSummary(result);

        onSuccessStatus?.(message, params.action);
        onActionEvent({
          action: params.action,
          cacheDiff: createDiff(before, after),
          category,
          payloadSummary: params.payloadSummary,
          replayAction: params.replayAction,
          replayable: Boolean(params.replayable),
          resultSummary: message,
          status: "success",
        });

        return result;
      } catch (error) {
        const after = takeSnapshot();
        const errorMessage = getDemoErrorMessage(error);

        onErrorStatus?.(errorMessage, params.action);
        onMutationError(error);
        onActionEvent({
          action: params.action,
          cacheDiff: createDiff(before, after),
          category,
          errorSummary: errorMessage,
          payloadSummary: params.payloadSummary,
          status: "error",
        });

        return null;
      }
    },
    [createDiff, takeSnapshot]
  );
}

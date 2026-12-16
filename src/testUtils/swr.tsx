import type { RenderHookOptions } from "@testing-library/react";
import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { SWRConfig } from "swr";

/** Wrapper with its own SWR cache, no deduping and no retries. */
export function createSWRWrapper() {
  const cache = new Map();
  return ({ children }: { children: ReactNode }) => (
    <SWRConfig
      value={{
        dedupingInterval: 0,
        provider: () => cache,
        shouldRetryOnError: false,
      }}
    >
      {children}
    </SWRConfig>
  );
}

/** Renders a hook with an isolated SWR cache. */
export function renderHookWithSWR<TResult, TProps>(
  hook: (props: TProps) => TResult,
  options: Omit<RenderHookOptions<TProps>, "wrapper"> = {}
) {
  return renderHook(hook, { ...options, wrapper: createSWRWrapper() });
}

export const wait = (ms = 20) =>
  new Promise((resolve) => setTimeout(resolve, ms));

import type { ScopedMutator } from "swr";
import { mutate as globalMutate } from "swr";

// Module-scoped, so the copied file compiles without @types/node; bundlers replace the expression.
declare const process: { env: { NODE_ENV?: string } };

/** Under a custom provider the global cache stays empty, so a forgotten `mutate` would do nothing, silently. */
export function warnIfNoCache(mutate: ScopedMutator, entries: number) {
  if (
    process.env.NODE_ENV !== "production" &&
    mutate === globalMutate &&
    entries === 0
  ) {
    console.warn(
      "swr-catalyst: SWR's global cache is empty, so nothing was reached. If the app sets a provider in <SWRConfig>, pass { mutate } from useSWRConfig()."
    );
  }
}

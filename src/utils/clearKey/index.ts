import type { Arguments, ScopedMutator } from "swr";

type KeyOrFilter = Arguments | ((key?: Arguments) => boolean);

/**
 * Empties the entries. SWR skips the re-render when data goes straight to `undefined` in a hook
 * that mounted with that data, so `null` goes first; both writes happen before React renders.
 */
export function clearKey(mutate: ScopedMutator, key: KeyOrFilter) {
  void mutate(key as Arguments, null, { revalidate: false });
  return mutate(key as Arguments, undefined, { revalidate: false });
}

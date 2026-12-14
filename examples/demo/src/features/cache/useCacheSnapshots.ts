import {
  captureCacheSnapshot,
  createCacheDiff,
} from "@demo/utils/cacheSnapshot";
import { useCallback } from "react";
import { useSWRConfig } from "swr";

export function useCacheSnapshots() {
  const { cache } = useSWRConfig();

  const takeSnapshot = useCallback(() => captureCacheSnapshot(cache), [cache]);

  return {
    createDiff: createCacheDiff,
    takeSnapshot,
  };
}

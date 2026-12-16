export type {
  CacheTarget,
  MutateCacheData,
  MutateCacheOptions,
  ResetCacheOptions,
  SWRKey,
} from "./types";

export { extractSWRKey } from "./utils/extractSWRKey";
export { mutateByGroup } from "./utils/mutateByGroup";
export { mutateById } from "./utils/mutateById";
export { resetCache } from "./utils/resetCache";

export { useCache } from "./hooks/useCache";

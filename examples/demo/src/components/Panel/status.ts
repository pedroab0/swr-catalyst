import type { SWRResponse } from "swr";

import type { ApiError } from "../../api/types";

type Fetch = Pick<SWRResponse<unknown>, "data" | "error" | "isValidating">;

/** The state a panel writes out, never shown by colour alone. */
export function statusOf({ data, error, isValidating }: Fetch) {
  if (error) {
    return (error as ApiError).status === 403
      ? { kind: "denied", label: "No access" }
      : { kind: "error", label: "Error" };
  }
  if (isValidating) {
    return { kind: "revalidating", label: "Revalidating" };
  }
  return data === undefined
    ? { kind: "empty", label: "Empty" }
    : { kind: "", label: "Up to date" };
}

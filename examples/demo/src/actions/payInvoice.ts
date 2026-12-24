import { mutateByGroup } from "swr-catalyst";

import type { Action } from "./types";

import { api } from "../api";
import { inGroup } from "./types";

/** Writes, then revalidates the billing group, emptying it first when asked. */
export function payInvoice(clear: boolean): Action {
  return {
    code: `await api.payInvoice()\nawait mutateByGroup("billing"${clear ? ", undefined, { clear: true }" : ""})`,
    hits: inGroup("billing"),
    run: async () => {
      await api.payInvoice();
      await mutateByGroup(
        "billing",
        undefined,
        clear ? { clear: true } : undefined
      );
    },
    tone: "billing",
  };
}

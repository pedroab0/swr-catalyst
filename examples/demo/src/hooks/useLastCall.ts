import { useRef, useState } from "react";

import type { Action } from "../actions/types";
import type { ApiError } from "../api/types";

/** The action on screen in Last call, and how it ended. */
export type LastCall = Action & {
  /** Grows with each call, so panels can restart their flash. */
  count: number;
  done?: boolean;
  error?: string;
};

/** Runs actions and keeps the latest one for Last call. */
export function useLastCall() {
  const [last, setLast] = useState<LastCall | null>(null);
  const count = useRef(0);

  const perform = async (action: Action) => {
    count.current += 1;
    const call = { ...action, count: count.current };
    // A newer call owns Last call by the time this one ends: leave it alone.
    const settle = (end: Partial<LastCall>) =>
      setLast((shown) =>
        shown?.count === call.count ? { ...call, done: true, ...end } : shown
      );
    setLast(call);
    try {
      await call.run();
      settle({});
    } catch (error) {
      const { message, status } = error as ApiError;
      settle({ error: `Failed with ${status}: ${message}.` });
    }
  };

  return { clear: () => setLast(null), last, perform };
}

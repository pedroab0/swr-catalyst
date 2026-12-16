import { resetCache } from "swr-catalyst";

import type { DemoKey } from "../keys";
import type { Action } from "./types";

const exceptMe = (key: DemoKey) => key.id !== "me";

/** The company is in params: the new keys fetch on their own, revalidating would fetch twice. */
export const changeCompany = (): Action => ({
  code: 'resetCache(["me"])',
  hits: exceptMe,
  run: () => resetCache(["me"]),
  tone: "id",
});

/** The role is in no key: the same keys must fetch again. */
export const changeRole = (): Action => ({
  code: 'resetCache(["me"], { revalidate: true })',
  hits: exceptMe,
  run: () => resetCache(["me"], { revalidate: true }),
  tone: "id",
});

/** Empties everything and fetches nothing. */
export const logout = (): Action => ({
  code: "resetCache()",
  hits: () => true,
  run: () => resetCache(),
  tone: "id",
});

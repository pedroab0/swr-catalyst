import { mutateByGroup } from "swr-catalyst";

import type { Member } from "../api/types";
import type { Action } from "./types";

import { api } from "../api";
import { inGroup } from "./types";

const newcomers = ["Gabi", "Hugo", "Iara", "Joana", "Lia"];

/** The nth member added in a session, with a unique id. */
export function newMember(companyId: string, n: number): Member {
  const name = newcomers[n % newcomers.length];
  const id = `${name.toLowerCase()}${n}`;
  return { email: `${id}@${companyId}.test`, id, name };
}

/** Optimistic write to a whole group; one request, rolled back if it fails. */
export function addMember(member: Member): Action {
  // One group, two shapes: the key tells which entry is which.
  const optimisticData = (_: unknown, shown: unknown, key: { id: string }) => {
    // The other company's entries are in the group too, emptied by resetCache.
    if (shown === undefined) {
      return shown;
    }
    return key.id === "members"
      ? [...(shown as Member[]), member]
      : (shown as number) + 1;
  };
  return {
    code: `await mutateByGroup("members", api.addMember(member), {
  optimisticData: (_, shown, key) =>
    shown === undefined ? shown
      : key.id === "members" ? [...shown, member]
      : shown + 1,
  populateCache: false,
})`,
    hits: inGroup("members"),
    run: () =>
      mutateByGroup<unknown, Member>("members", api.addMember(member), {
        optimisticData,
        populateCache: false,
      }),
    tone: "members",
    undo: "Members and Pending were rolled back.",
  };
}

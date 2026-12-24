import { mutateById } from "swr-catalyst";

import type { Member } from "../api/types";
import type { Action } from "./types";

import { api } from "../api";

/** Writes the API answer to one member by params, then revalidates the list by id. */
export function renameMember(member: Member): Action {
  const first = member.name.split(" ")[0];
  const name = member.name === first ? `${first} Souza` : first;
  const target = { id: "member", params: { memberId: member.id } };
  return {
    code: `await mutateById({ id: "member", params: { memberId: "${member.id}" } }, api.renameMember("${member.id}", "${name}"), { revalidate: false })\nawait mutateById("members")`,
    hits: (key) => key.id === "member" || key.id === "members",
    run: async () => {
      await mutateById(target, api.renameMember(member.id, name), {
        revalidate: false,
      });
      await mutateById("members");
    },
    tone: "id",
  };
}

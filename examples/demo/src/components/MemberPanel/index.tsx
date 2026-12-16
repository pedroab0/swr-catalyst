import useSWR from "swr";

import type { Member } from "../../api/types";
import type { PanelBaseProps } from "../Panel";

import { api } from "../../api";
import { keys } from "../../keys";
import { Panel } from "../Panel";

/** The open member: each one opened becomes its own cache entry, told apart by params. */
export function MemberPanel({
  memberId,
  ...base
}: PanelBaseProps & { memberId: string | null }) {
  const key = keys.member(base.companyId, memberId ?? "");
  const swr = useSWR<Member>(base.on && memberId ? key : null, api.member);
  return (
    <Panel {...base} shown={key} swr={swr} title="Member">
      {(member) => (
        <>
          <div className="name">{member.name}</div>
          <div className="sub">{member.email}</div>
        </>
      )}
    </Panel>
  );
}

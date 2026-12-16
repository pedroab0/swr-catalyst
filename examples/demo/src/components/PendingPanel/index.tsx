import useSWR from "swr";
import { useCache } from "swr-catalyst";

import type { Member } from "../../api/types";
import type { PanelBaseProps } from "../Panel";

import { api } from "../../api";
import { keys } from "../../keys";
import { Panel } from "../Panel";

/** Reads by id only: there is one "members" entry per company, and the old one is emptied. */
function MemberCount() {
  const members = useCache<Member[]>("members");
  return members ? (
    <span className="count"> · {members.length} members</span>
  ) : null;
}

/** In both groups, so adding a member and paying both reach it. */
export function PendingPanel(base: PanelBaseProps) {
  const key = keys.pending(base.companyId);
  const swr = useSWR(base.on ? key : null, api.pending);
  return (
    <Panel
      {...base}
      heading={<MemberCount />}
      shown={key}
      swr={swr}
      title="Pending payments"
    >
      {(pending) => (
        <>
          <div className="big">{pending}</div>
          <div className="sub">
            {pending === 1 ? "payment pending" : "payments pending"}
          </div>
        </>
      )}
    </Panel>
  );
}

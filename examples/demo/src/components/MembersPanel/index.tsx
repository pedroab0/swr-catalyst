import useSWR from "swr";

import type { PanelBaseProps } from "../Panel";

import { api } from "../../api";
import { keys } from "../../keys";
import { Panel } from "../Panel";

import "./styles.css";

type MembersPanelProps = PanelBaseProps & {
  memberId: string | null;
  onOpen: (memberId: string) => void;
};

/** The company's members; picking one opens it in the Member panel. */
export function MembersPanel({ memberId, onOpen, ...base }: MembersPanelProps) {
  const key = keys.members(base.companyId);
  const swr = useSWR(base.on ? key : null, api.members);
  return (
    <Panel {...base} shown={key} swr={swr} title="Members">
      {(members) => (
        <ul className="list">
          {members.map((member) => (
            <li key={member.id}>
              <button
                aria-pressed={member.id === memberId}
                onClick={() => onOpen(member.id)}
                type="button"
              >
                {member.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

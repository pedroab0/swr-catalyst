import { useCache } from "swr-catalyst";

import type { Member } from "../../api/types";

export function RenameButton(props: {
  disabled: boolean;
  memberId: string | null;
  onRename: (member: Member) => void;
}) {
  // A target with params: every opened member is cached, this picks the open one.
  const member = useCache<Member>(
    props.memberId
      ? { id: "member", params: { memberId: props.memberId } }
      : null
  );
  return (
    <button
      className="btn"
      disabled={props.disabled || !member}
      onClick={() => member && props.onRename(member)}
      type="button"
    >
      <span aria-hidden="true" className="dot id" />
      Rename {member?.name.split(" ")[0]}
    </button>
  );
}

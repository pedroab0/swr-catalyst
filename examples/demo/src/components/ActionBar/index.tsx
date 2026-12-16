import type { Member } from "../../api/types";

import { RenameButton } from "./RenameButton";

import "./styles.css";

type ActionBarProps = {
  clearFirst: boolean;
  disabled: boolean;
  failNext: boolean;
  memberId: string | null;
  onAdd: () => void;
  onClearFirst: (on: boolean) => void;
  onFailNext: (on: boolean) => void;
  onPay: () => void;
  onRename: (member: Member) => void;
};

/** The writes, each dotted with the colour of what it reaches, and their options. */
export function ActionBar(props: ActionBarProps) {
  return (
    <div className="bar">
      <button
        className="btn"
        disabled={props.disabled}
        onClick={props.onAdd}
        type="button"
      >
        <span aria-hidden="true" className="dot members" />
        Add member
      </button>
      <RenameButton
        disabled={props.disabled}
        memberId={props.memberId}
        onRename={props.onRename}
      />
      <button
        className="btn"
        disabled={props.disabled}
        onClick={props.onPay}
        type="button"
      >
        <span aria-hidden="true" className="dot billing" />
        Pay invoice
      </button>
      <span className="spacer" />
      <label className="toggle">
        <input
          checked={props.clearFirst}
          onChange={(event) => props.onClearFirst(event.target.checked)}
          type="checkbox"
        />
        Clear first
      </label>
      <label className="toggle">
        <input
          checked={props.failNext}
          onChange={(event) => props.onFailNext(event.target.checked)}
          type="checkbox"
        />
        Fail next
      </label>
    </div>
  );
}

import { useCache } from "swr-catalyst";

import type { Me, Role, Session } from "../../api/types";

import { keys } from "../../keys";

import "./styles.css";

type SessionBarProps = {
  loggedIn: boolean;
  onChange: (next: Session) => void;
  onLogin: () => void;
  onLogout: () => void;
  session: Session;
};

/** Company, role and user: changing any of them resets the cache. */
export function SessionBar(props: SessionBarProps) {
  const { loggedIn, onChange, onLogin, onLogout, session } = props;
  // The whole key: works before the first fetch and never flickers on reset.
  const me = useCache<Me>(keys.me);

  return (
    <div className="bar">
      <label className="field">
        Company
        <select
          disabled={!loggedIn}
          onChange={(event) =>
            onChange({ ...session, companyId: event.target.value })
          }
          value={session.companyId}
        >
          <option value="acme">Acme</option>
          <option value="globex">Globex</option>
        </select>
      </label>
      <label className="field">
        Role
        <select
          disabled={!loggedIn}
          onChange={(event) =>
            onChange({ ...session, role: event.target.value as Role })
          }
          value={session.role}
        >
          <option value="manager">Manager</option>
          <option value="team">Team</option>
        </select>
      </label>
      <span className="spacer" />
      {me && <span className="user">{me.name}</span>}
      <button
        className="btn"
        onClick={loggedIn ? onLogout : onLogin}
        type="button"
      >
        {loggedIn ? "Log out" : "Log in"}
      </button>
    </div>
  );
}

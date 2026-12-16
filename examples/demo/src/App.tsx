import { useEffect, useReducer, useRef, useState } from "react";
import useSWR, { SWRConfig } from "swr";

import type { Action } from "./actions/types";
import type { Session } from "./api/types";

import { useLastCall } from "./hooks/useLastCall";

import { ActionBar } from "./components/ActionBar";
import { CacheStrip } from "./components/CacheStrip";
import { Intro } from "./components/Intro";
import { InvoicePanel } from "./components/InvoicePanel";
import { LastCall } from "./components/LastCall";
import { MemberPanel } from "./components/MemberPanel";
import { MembersPanel } from "./components/MembersPanel";
import { PendingPanel } from "./components/PendingPanel";
import { SessionBar } from "./components/SessionBar";

import { addMember, newMember } from "./actions/addMember";
import { payInvoice } from "./actions/payInvoice";
import { renameMember } from "./actions/renameMember";
import { changeCompany, changeRole, logout } from "./actions/session";
import { api } from "./api";
import { firstSession } from "./api/data";
import { keys } from "./keys";

/** The member open in the Member panel when a company is picked. */
const firstMember: Record<string, string> = { acme: "carla", globex: "eva" };

/** Session and UI state. Every swr-catalyst call lives in ./actions. */
function Demo() {
  const [session, setSession] = useState(firstSession);
  const [loggedIn, setLoggedIn] = useState(true);
  const [memberId, setMemberId] = useState<string | null>(firstMember.acme);
  const [clearFirst, setClearFirst] = useState(false);
  const [failNext, setFailNext] = useState(false);
  const added = useRef(0);
  const { clear, last, perform } = useLastCall();

  // The cache strip re-renders with Demo: panels and "me" report their changes here.
  const [, refresh] = useReducer((count: number) => count + 1, 0);
  const me = useSWR(loggedIn ? keys.me : null, api.me).data;
  // biome-ignore lint/correctness/useExhaustiveDependencies: me is the trigger, not an input.
  useEffect(refresh, [me]);

  // "Fail next" breaks the next write only.
  const write = (action: Action) => {
    if (failNext) {
      api.failNext();
      setFailNext(false);
    }
    perform(action);
  };

  const onAdd = () => {
    write(addMember(newMember(session.companyId, added.current)));
    added.current += 1;
  };

  const onSession = (next: Session) => {
    api.setSession(next);
    setSession(next);
    if (next.companyId === session.companyId) {
      perform(changeRole());
      return;
    }
    setMemberId(firstMember[next.companyId]);
    perform(changeCompany());
  };

  const onLogout = () => {
    api.setSession(null);
    setLoggedIn(false);
    perform(logout());
  };

  const onLogin = () => {
    api.setSession(session);
    setLoggedIn(true);
    clear();
  };

  const panel = {
    companyId: session.companyId,
    last,
    on: loggedIn,
    onChange: refresh,
  };

  return (
    <div className="page">
      <Intro />
      <main className="app">
        <SessionBar
          loggedIn={loggedIn}
          onChange={onSession}
          onLogin={onLogin}
          onLogout={onLogout}
          session={session}
        />
        <ActionBar
          clearFirst={clearFirst}
          disabled={!loggedIn}
          failNext={failNext}
          memberId={memberId}
          onAdd={onAdd}
          onClearFirst={setClearFirst}
          onFailNext={setFailNext}
          onPay={() => write(payInvoice(clearFirst))}
          onRename={(member) => write(renameMember(member))}
        />
        <section aria-label="Panels" className="panels">
          <MembersPanel {...panel} memberId={memberId} onOpen={setMemberId} />
          <MemberPanel {...panel} memberId={memberId} />
          <PendingPanel {...panel} />
          <InvoicePanel {...panel} />
        </section>
        <LastCall last={last} />
        <CacheStrip />
      </main>
    </div>
  );
}

export function App() {
  return (
    <SWRConfig value={{ revalidateOnFocus: false, shouldRetryOnError: false }}>
      <Demo />
    </SWRConfig>
  );
}

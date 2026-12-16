import type { ReactNode } from "react";
import { useEffect } from "react";
import type { SWRResponse } from "swr";

import type { LastCall } from "../../hooks/useLastCall";
import type { DemoKey } from "../../keys";

import { api } from "../../api";
import { KeyText } from "./KeyText";
import { statusOf } from "./status";

import "./styles.css";

/** What every panel gets from Demo. */
export type PanelBaseProps = {
  companyId: string;
  last: LastCall | null;
  /** Fetch only while logged in. */
  on: boolean;
  onChange: () => void;
};

type PanelProps<T> = Omit<PanelBaseProps, "companyId" | "on"> & {
  /** Renders the data once there is some. */
  children: (data: T) => ReactNode;
  heading?: ReactNode;
  shown: DemoKey;
  swr: SWRResponse<T>;
  title: string;
};

/** Frame shared by all panels: title, key, body, state and fetch count. */
export function Panel<T>(props: PanelProps<T>) {
  const { children, heading, last, onChange, shown, swr, title } = props;
  const { data, error, isValidating } = swr;
  const status = statusOf(swr);
  const lit = last?.hits(shown) ? last : null;

  // The cache strip lives in Demo: tell it whenever this entry changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: these are the triggers, not inputs.
  useEffect(onChange, [data, error, isValidating]);

  let body: ReactNode;
  if (error) {
    body = <p className={`note ${status.kind}`}>{(error as Error).message}</p>;
  } else if (data === undefined) {
    body = (
      <p className="note">{isValidating ? "No data. Fetching…" : "No data."}</p>
    );
  } else {
    body = children(data);
  }

  return (
    <article
      aria-label={title}
      className={lit ? `panel lit-${lit.tone} flash-${lit.count % 2}` : "panel"}
      data-lit={lit?.tone}
    >
      <h2>
        {title}
        {heading}
      </h2>
      <KeyText shown={shown} />
      <div className="body">{body}</div>
      <div className="foot">
        <span className={`state ${status.kind}`}>{status.label}</span>
        <span>fetched {api.fetched(shown.id)}×</span>
      </div>
    </article>
  );
}

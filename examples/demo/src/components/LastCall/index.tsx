import type { LastCall as Call } from "../../hooks/useLastCall";

import { CopyButton } from "../CopyButton";
import { GroupTag } from "../GroupTag";

import "./styles.css";

function Code({ code }: { code: string }) {
  // Colour the group a call reaches, never an id with the same name.
  const parts = code.split(/(?<=mutateByGroup\()"(members|billing)"/);
  return parts.map((part, index) =>
    index % 2 ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: the parts never reorder.
      <GroupTag key={index} name={part} quoted />
    ) : (
      part
    )
  );
}

/** The code the last action ran, and how it ended. Announced to screen readers. */
export function LastCall({ last }: { last: Call | null }) {
  let status = "";
  if (last?.error) {
    status = `${last.error} ${last.undo ?? ""}`;
  } else if (last) {
    status = last.done ? "Done." : "Running…";
  }
  return (
    <section aria-label="Last call" className="lastcall">
      <h2 className="label">Last call</h2>
      <div aria-live="polite" className="call">
        {last ? (
          <pre>
            <Code code={last.code} />
          </pre>
        ) : (
          <p className="note">Nothing yet. Try an action above.</p>
        )}
        {status && (
          <p className={last?.error ? "notice" : "note"}>{status.trim()}</p>
        )}
      </div>
      <CopyButton text={last?.code ?? null} />
    </section>
  );
}

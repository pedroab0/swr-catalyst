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

/** "Running…", "Done." or the error, with what was undone. */
function statusOf(last: Call | null): string {
  if (!last) {
    return "";
  }
  if (last.error) {
    return `${last.error} ${last.undo ?? ""}`.trim();
  }
  return last.done ? "Done." : "Running…";
}

/** The code the last action ran, and how it ended. Announced to screen readers. */
export function LastCall({ last }: { last: Call | null }) {
  const status = statusOf(last);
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
        {status && <p className={last?.error ? "notice" : "note"}>{status}</p>}
      </div>
      <CopyButton text={last?.code ?? null} />
    </section>
  );
}

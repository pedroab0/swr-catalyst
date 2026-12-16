import type { DemoKey } from "../../keys";

import { GroupTag } from "../GroupTag";

const fields = (params: Record<string, string>) =>
  Object.entries(params)
    .map(([name, value]) => `${name}: ${JSON.stringify(value)}`)
    .join(", ");

/** The panel's key written as code, with each group in its colour. */
export function KeyText({ shown }: { shown: DemoKey }) {
  const groups = [shown.group ?? []].flat();
  const tags = groups.map((group, index) => (
    <span key={group}>
      {index > 0 && ", "}
      <GroupTag name={group} quoted />
    </span>
  ));
  return (
    <p className="key">
      {`{ id: "${shown.id}"`}
      {groups.length > 0 && (
        <>
          {", group: "}
          {Array.isArray(shown.group) ? <>[{tags}]</> : tags}
        </>
      )}
      {shown.params && `, params: { ${fields(shown.params)} }`}
      {" }"}
    </p>
  );
}

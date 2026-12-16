import "./styles.css";

/** A group name in its colour: the same on keys, Last call and the cache strip. */
export function GroupTag({
  name,
  quoted = false,
}: {
  name: string;
  /** Show it as a string in code: "members". */
  quoted?: boolean;
}) {
  return <span className={`g g-${name}`}>{quoted ? `"${name}"` : name}</span>;
}

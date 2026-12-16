import { useSWRConfig } from "swr";
import { extractSWRKey } from "swr-catalyst";

import { GroupTag } from "../GroupTag";

import "./styles.css";

const fields = (params: unknown) =>
  `{${Object.entries(params as Record<string, string>)
    .sort()
    .map(([name, value]) => `${name}: ${value}`)
    .join(", ")}}`;

/** Every cache entry, read back with extractSWRKey. Re-renders with Demo, which hears every panel change. */
export function CacheStrip() {
  const { cache } = useSWRConfig();
  const entries = [...cache.keys()].flatMap((cacheKey) => {
    const key = extractSWRKey(cacheKey);
    return key
      ? [{ cacheKey, empty: cache.get(cacheKey)?.data === undefined, key }]
      : [];
  });

  return (
    <section aria-label="Cache" className="cache">
      <h2 className="label">Cache</h2>
      <ul className="entries">
        {entries.map(({ cacheKey, empty, key }) => (
          <li className={empty ? "entry cleared" : "entry"} key={cacheKey}>
            <span className="id">{key.id}</span>
            {[key.group ?? []].flat().map((group) => (
              <GroupTag key={group} name={group} />
            ))}
            {key.params !== undefined && (
              <span className="p">{fields(key.params)}</span>
            )}
            {empty && <span className="tag">(empty)</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

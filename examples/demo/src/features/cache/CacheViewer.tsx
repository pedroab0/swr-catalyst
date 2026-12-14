import { useCacheSnapshots } from "@demo/features/cache/useCacheSnapshots";
import type { CacheSnapshotRow } from "@demo/types";
import { useState } from "react";

export function CacheViewer() {
  const { takeSnapshot } = useCacheSnapshots();
  const [rows, setRows] = useState<CacheSnapshotRow[]>([]);

  function refreshRows() {
    setRows(takeSnapshot().rows);
  }

  return (
    <section className="panel">
      <div className="panelHeader">
        <h2>Cache Viewer</h2>
        <button onClick={refreshRows} type="button">
          Refresh cache snapshot
        </button>
      </div>
      <p className="muted">
        In-screen guide: run mutations/utilities first, then refresh to inspect
        raw SWR keys, parsed keys, and cache payload changes.
      </p>

      {rows.length === 0 ? (
        <p className="muted">
          No snapshot yet. Click refresh to inspect current SWR cache.
        </p>
      ) : null}

      {rows.map((row, index) => (
        <article className="cacheRow" key={row.cacheKey}>
          <h3>Entry {index + 1}</h3>
          <p className="muted">Raw key</p>
          <pre>{row.cacheKey}</pre>
          <p className="muted">extractSWRKey</p>
          <pre>{row.extractedKey}</pre>
          <p className="muted">Cache value</p>
          <pre>{row.value}</pre>
        </article>
      ))}
    </section>
  );
}

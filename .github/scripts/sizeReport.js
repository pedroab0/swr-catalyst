// Compares two `size-limit --json` reports and prints a Markdown table for the PR comment.
// Usage: node sizeReport.js base.json head.json
import { readFileSync } from "node:fs";

const read = (path) => {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return [];
  }
};

const format = (bytes) =>
  bytes >= 1000 ? `${(bytes / 1000).toFixed(2)} kB` : `${bytes} B`;

const change = (size, before) => {
  if (before === undefined) {
    return "new";
  }
  if (size === before) {
    return "=";
  }
  const percent = ((size - before) / before) * 100;
  return `${percent > 0 ? "+" : ""}${percent.toFixed(1)}%`;
};

export function sizeReport(base, head) {
  const before = new Map(base.map((check) => [check.name, check.size]));
  const rows = head.map(
    (check) =>
      `| ${check.passed ? "" : "❌ "}${check.name} | ${format(check.size)} | ${format(check.sizeLimit)} | ${change(check.size, before.get(check.name))} |`
  );
  const names = new Set(head.map((check) => check.name));
  for (const check of base) {
    if (!names.has(check.name)) {
      rows.push(`| ${check.name} | — | — | removed |`);
    }
  }
  return [
    "## Bundle size",
    "",
    "| Check | Size | Limit | Change |",
    "| :--- | ---: | ---: | ---: |",
    ...rows,
    "",
    "Minified and gzipped, compared with the base branch.",
  ].join("\n");
}

if (process.argv[1] === import.meta.filename) {
  const [basePath, headPath] = process.argv.slice(2);
  console.log(sizeReport(read(basePath), read(headPath)));
}

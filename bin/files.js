import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";

const SRC = new URL("../src/", import.meta.url);
const read = (rel) => readFileSync(new URL(rel, SRC), "utf8");

export const PACKAGE = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8")
);
export const VERSION = PACKAGE.version;

/** Public functions in menu order, with the hint the menu shows. */
export const FUNCTIONS = {
  mutateById: "revalidate or update by id",
  mutateByGroup: "revalidate or update by group",
  resetCache: "clear on logout or tenant switch",
  useCache: "read cached data without fetching",
  extractSWRKey: "parse a cache key",
};

const importsOf = (rel) =>
  [...read(rel).matchAll(/from\s+["'](\.\.?\/[^"']+)["']/g)].map(([, spec]) => {
    const base = posix.join(posix.dirname(rel), spec);
    return existsSync(new URL(`${base}.ts`, SRC))
      ? `${base}.ts`
      : `${base}/index.ts`;
  });
const idOf = (rel) => posix.basename(rel.replace(/\/index\.ts$/, ""), ".ts");

/** Every file `src/index.ts` reaches, by name: `{ rel, deps }`. Computed, so new internal files come along. */
export const FILES = {};
const visit = (rel) => {
  const id = idOf(rel);
  if (FILES[id]) return;
  const deps = importsOf(rel);
  FILES[id] = { deps: deps.map(idOf), rel };
  deps.forEach(visit);
};
importsOf("index.ts").forEach(visit);
FILES.index = { deps: [], rel: "index.ts" };

/** Comments, strings, then what formatters add or drop. */
const TOKENS =
  /(\/\/.*|\/\*[\s\S]*?\*\/)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|\s+|;/g;
/** Formatter changes (spaces, semicolons, quotes, trailing commas, parens) don't count as edits. */
const normalize = (code) =>
  code
    .replace(TOKENS, (_, comment, text) => {
      if (comment) return comment.replace(/\s+/g, "");
      return text ? `"${text.slice(1, -1).replace(/\\(['"])/g, "$1")}"` : "";
    })
    .replace(/,(?=[)\]}>])/g, "")
    .replace(/([=(<:,])[|&](?![|&])/g, "$1")
    .replace(/\((\w+)\)=>/g, "$1=>")
    .replace(/return\((.*?)\)\}/g, "return$1}");
/** How 1.0.0 hashed. Never change it: it is what those files carry in the header. */
const normalizeV1 = (code) =>
  code
    .replace(/\s+|;/g, "")
    .replace(/'/g, '"')
    .replace(/,(?=[)\]}>])/g, "")
    .replace(/([=(<:,])\|/g, "$1")
    .replace(/\((\w+)\)=>/g, "$1=>");
const sha = (text) =>
  createHash("sha256").update(text).digest("hex").slice(0, 12);
export const hash = (code) => sha(normalize(code));
const HEADER = /^\uFEFF?\/\/ swr-catalyst@(\S+) ([0-9a-f]{12})[^\S\n]*$/m;

const indexFor = (functions) =>
  read("index.ts")
    .split("\n")
    .filter((line) => {
      const name = line.match(/^export \{ (\w+) \}/)?.[1];
      return !name || functions.includes(name);
    })
    .join("\n");

/** `[name, line]` of each export of an index, types included. */
const exportsOf = (code) =>
  [...code.matchAll(/^export (type )?\{([^}]+)\} (from .*)/gm)].flatMap(
    ([, type = "", names, from]) =>
      (names.match(/\w+/g) ?? []).map((name) => [
        name,
        `export ${type}{ ${name} } ${from}`,
      ])
  );

/**
 * Reads `dir` and decides what to do with each file. Writes nothing.
 * - `add`: functions to copy on top of what is there (also brings `index`).
 * - `only`: file names to touch; others stay as they are. Default: everything already copied.
 * - `force`: `true` overwrites every edited file, an array only the named ones.
 */
export function plan(dir, { add = [], only, force = false } = {}) {
  const exists = (id) => existsSync(join(dir, FILES[id].rel));
  const present = Object.keys(FILES).filter(exists);
  const roots = only ?? [...present, ...add, ...(add.length ? ["index"] : [])];
  const reached = new Set();
  const walk = (id) => {
    if (reached.has(id)) return;
    reached.add(id);
    FILES[id].deps.forEach(walk);
  };
  roots.forEach(walk);
  // Deleted files only come back when something still imports them.
  const wanted = Object.keys(FILES).filter(
    (id) => roots.includes(id) || (reached.has(id) && !exists(id))
  );
  const functions = Object.keys(FUNCTIONS).filter(
    (id) => exists(id) || wanted.includes(id)
  );

  return wanted.map((id) => {
    const { rel } = FILES[id];
    const path = join(dir, rel);
    const content = id === "index" ? indexFor(functions) : read(rel);
    const entry = { content, hash: hash(content), id, path, rel };
    if (!existsSync(path)) return { ...entry, state: "absent", write: true };

    const current = readFileSync(path, "utf8");
    const header = current.match(HEADER);
    const body = current.replace(HEADER, "");
    const now = hash(body);
    let state = "edited";
    if (now === entry.hash) state = "current";
    else if (!header) state = "foreign";
    else if ([now, sha(normalizeV1(body))].includes(header[2]))
      state = "outdated";
    else if (header[2] !== entry.hash) state = "news";
    const forced =
      force === true || (Array.isArray(force) && force.includes(id));
    const missing =
      id === "index"
        ? exportsOf(content)
            .filter(([name]) => !new RegExp(`\\b${name}\\b`).test(current))
            .map(([, line]) => line)
        : [];
    // The index changes with the functions copied: with every export there, nothing was missed.
    if (id === "index" && state === "news" && !missing.length) state = "edited";
    return {
      ...entry,
      from: header?.[1],
      missing,
      state,
      write: state === "outdated" || (state !== "current" && Boolean(forced)),
    };
  });
}

export function apply(entries) {
  for (const entry of entries.filter((e) => e.write)) {
    mkdirSync(dirname(entry.path), { recursive: true });
    writeFileSync(
      entry.path,
      `// swr-catalyst@${VERSION} ${entry.hash}\n\n${entry.content}`
    );
  }
}

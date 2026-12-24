// @vitest-environment node
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";

import { FILES, FUNCTIONS, hash, VERSION } from "./files.js";
import { run } from "./run.js";

const ALL = [
  "types",
  "extractSWRKey",
  "mutateByGroup",
  "mutateMatching",
  "mutateById",
  "matchesTarget",
  "resetCache",
  "useCache",
  "index",
];
const DIR = "src/lib/swr-catalyst";
let cwd;

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), "swr-catalyst-"));
  writeFileSync(join(cwd, "package.json"), "{}");
  writeFileSync(join(cwd, "tsconfig.json"), "{}");
  mkdirSync(join(cwd, "node_modules/swr"), { recursive: true });
  writeFileSync(
    join(cwd, "node_modules/swr/package.json"),
    '{"name":"swr","version":"2.5.1"}'
  );
  mkdirSync(join(cwd, "src"));
});
afterEach(() => rmSync(cwd, { force: true, recursive: true }));

async function cli(argv, { keys, tty = false } = {}) {
  let out = "";
  const stdout = {
    hasColors: () => tty,
    isTTY: tty,
    write: (text) => {
      out += text;
      return true;
    },
  };
  const stdin = Object.assign(new PassThrough(), {
    isTTY: tty,
    setRawMode() {},
  });
  const pending = run(argv, { cwd, stdin, stdout });
  for (const key of keys ?? []) {
    await new Promise((r) => setTimeout(r, key === "\x1b" ? 0 : 5));
    stdin.write(key);
  }
  return { code: await pending, out };
}

const file = (id) => join(cwd, DIR, FILES[id].rel);
const copied = () => ALL.filter((id) => existsSync(file(id)));
const body = (id) => readFileSync(file(id), "utf8").replace(/^.*\n\n/, "");
const edit = (id, fn) =>
  writeFileSync(file(id), fn(readFileSync(file(id), "utf8")));
/** A file as an older version left it: `from` version, and `content` with `extra` edits on top. */
const fromOld = (id, { content = `${body(id)}\n// old\n`, extra = "" } = {}) =>
  writeFileSync(
    file(id),
    `// swr-catalyst@0.9.0 ${hash(content)}\n\n${content}${extra}`
  );
const editedFile = (id) =>
  edit(id, (code) => `${code}\nexport const mine = 1;\n`);
const warning = (out) => out.slice(out.indexOf("▲  "));

describe("add", () => {
  it("copies the five functions without asking or coloring outside a terminal", async () => {
    const { code, out } = await cli(["add"]);
    expect(code).toBe(0);
    expect(copied()).toEqual(ALL);
    expect(out).toContain("11 files copied");
    expect(out).not.toContain("\x1b");
    expect(readFileSync(file("types"), "utf8")).toMatch(
      new RegExp(`^// swr-catalyst@${VERSION} [0-9a-f]{12}\\n\\n`)
    );
  });

  it("copies one function with what it imports, then adds another to the index", async () => {
    await cli(["add", "useCache"]);
    expect(copied()).toEqual([
      "types",
      "extractSWRKey",
      "matchesTarget",
      "useCache",
      "index",
    ]);
    expect(body("index")).not.toContain("mutateById");

    await cli(["add", "mutateById"]);
    expect(body("index")).toContain("export { mutateById }");
    expect(body("index")).toContain("export { useCache }");
    expect(body("index")).not.toContain("resetCache");
  });

  it("uses lib/ without src/, and --dir", async () => {
    rmSync(join(cwd, "src"), { recursive: true });
    await cli(["add", "resetCache"]);
    expect(
      existsSync(join(cwd, "lib/swr-catalyst/utils/resetCache/index.ts"))
    ).toBe(true);
    await cli(["add", "resetCache", "--dir", "app/cache"]);
    expect(existsSync(join(cwd, "app/cache/index.ts"))).toBe(true);
  });

  it("shows the line to add when the index was edited", async () => {
    await cli(["add", "resetCache"]);
    editedFile("index");
    const { code, out } = await cli(["add", "useCache"]);
    expect(code).toBe(0);
    expect(body("index")).not.toContain("useCache");
    expect(warning(out)).toContain(
      'export { useCache } from "./hooks/useCache";'
    );
  });
});

describe("file states", () => {
  beforeEach(() => cli(["add"]));

  it.each([
    ["current", () => {}, false, false],
    ["outdated", (id) => fromOld(id), true, true],
    ["edited", editedFile, false, true],
    [
      "edited, with news",
      (id) => fromOld(id, { extra: "export const mine = 1;\n" }),
      false,
      true,
    ],
    [
      "not ours",
      (id) => edit(id, (code) => code.replace(/^.*\n\n/, "// mine\n")),
      false,
      true,
    ],
  ])(
    "%s: update writes %s, --force writes %s",
    async (_, setup, writes, forcedWrites) => {
      for (const [argv, expected] of [
        [["update"], writes],
        [["update", "--force"], forcedWrites],
      ]) {
        setup("resetCache");
        const before = readFileSync(file("resetCache"), "utf8");
        await cli(argv);
        expect(readFileSync(file("resetCache"), "utf8") !== before).toBe(
          expected
        );
      }
    }
  );

  it("warns last about kept files with news, with a command that fixes them", async () => {
    fromOld("resetCache", { extra: "export const mine = 1;\n" });
    edit("useCache", (code) => code.replace(/^.*\n\n/, "// mine\n"));
    editedFile("mutateById");
    const { code, out } = await cli(["update", "--dir", DIR]);
    expect(code).toBe(0);
    const block = warning(out);
    expect(block).toMatch(/^▲ {2}2 FILES WERE NOT UPDATED/);
    expect(block).toContain("utils/resetCache/index.ts  still on 0.9.0");
    expect(block).toContain(
      "hooks/useCache/index.ts    not created by swr-catalyst"
    );
    expect(block).not.toContain("mutateById");
    expect(block).toContain(`compare/v0.9.0...v${VERSION}`);
    expect(out).toContain("up to date, 1 with your edits");
    expect(out.trimEnd().endsWith("└")).toBe(true);

    const command = block.match(/npx swr-catalyst@latest (.*)/)[1].split(" ");
    expect(command).toEqual([
      "update",
      "resetCache",
      "useCache",
      "--dir",
      DIR,
      "--force",
    ]);
    await cli(command);
    expect(body("mutateById")).toContain("mine");
    editedFile("resetCache");
    const again = await cli(["update"]);
    expect(again.out).not.toContain("▲");
    expect(again.out).toContain("2 with your edits");
  });

  it("has no warning when nothing new was missed", async () => {
    editedFile("resetCache");
    expect((await cli(["update"])).out).not.toContain("NOT UPDATED");
  });

  it("forces only the named files", async () => {
    editedFile("resetCache");
    editedFile("useCache");
    await cli(["update", "resetCache", "--force"]);
    expect(body("resetCache")).not.toContain("mine");
    expect(body("useCache")).toContain("mine");
  });

  it("does not bring back a deleted file, but creates a missing import", async () => {
    rmSync(file("resetCache"));
    rmSync(join(cwd, DIR, "utils/matchesTarget"), { recursive: true });
    await cli(["update"]);
    expect(existsSync(file("resetCache"))).toBe(false);
    expect(existsSync(file("matchesTarget"))).toBe(true);
    expect(body("index")).not.toContain("resetCache");
  });

  it("ignores formatting and line endings, but not a changed operator", async () => {
    edit("matchesTarget", (code) =>
      code.replace(/"/g, "'").replace(/;\n/g, "\n").replace(/\n/g, "\r\n")
    );
    expect((await cli(["status"])).code).toBe(0);
    edit("matchesTarget", (code) => code.replace("===", "!=="));
    const { out } = await cli(["status"]);
    expect(out).toContain("~ utils/matchesTarget/index.ts");
  });

  it("writes nothing with --dry-run or status", async () => {
    fromOld("resetCache");
    rmSync(file("types"));
    const before = readFileSync(file("resetCache"), "utf8");
    const dry = await cli(["update", "--dry-run"]);
    expect(dry.out).toContain("2 files would be updated");
    const status = await cli(["status"]);
    expect(status.code).toBe(1);
    expect(status.out).toContain(
      `↑ utils/resetCache/index.ts      ${VERSION} available`
    );
    expect(status.out).toContain(`+ types/index.ts`);
    expect(readFileSync(file("resetCache"), "utf8")).toBe(before);
    expect(existsSync(file("types"))).toBe(false);
  });

  it("status shows edited files with news and files it did not create", async () => {
    fromOld("resetCache", { extra: "export const mine = 1;\n" });
    edit("useCache", (code) => code.replace(/^.*\n\n/, "// mine\n"));
    const { code, out } = await cli(["status"]);
    expect(code).toBe(1);
    expect(out).toContain(
      `! utils/resetCache/index.ts      edited by you, ${VERSION} has changes`
    );
    expect(out).toContain(
      "! hooks/useCache/index.ts        not created by swr-catalyst"
    );
  });
});

describe("errors", () => {
  it.each([
    [
      ["update", "useCache"],
      '"useCache" is not in src/lib/swr-catalyst. Run add useCache.',
      true,
    ],
    [
      ["add", "mutateAll"],
      'Unknown function "mutateAll". Available: mutateById, mutateByGroup',
    ],
    [["add", "--foo"], 'Unknown option "--foo". Run with --help.'],
    [["add", "--dir"], "--dir needs a value. Run with --help."],
    [
      ["status"],
      "Nothing found in src/lib/swr-catalyst. Run add, or use --dir.",
    ],
    [["remove"], 'Unknown command "remove". Run with --help.'],
  ])("%j", async (argv, message, partial) => {
    if (partial) await cli(["add", "resetCache"]);
    const { code, out } = await cli(argv);
    expect(code).toBe(1);
    expect(out).toContain(message);
  });

  it("needs a package.json", async () => {
    rmSync(join(cwd, "package.json"));
    expect(await cli(["add"])).toEqual({
      code: 1,
      out: expect.stringContaining("No package.json here."),
    });
  });

  it("warns about a JavaScript project and an old swr, with the project's package manager", async () => {
    rmSync(join(cwd, "tsconfig.json"));
    writeFileSync(
      join(cwd, "node_modules/swr/package.json"),
      '{"version":"2.2.5"}'
    );
    writeFileSync(join(cwd, "pnpm-lock.yaml"), "");
    const { code, out } = await cli(["add"]);
    expect(code).toBe(0);
    expect(out).toContain("In a JavaScript project, use npm i swr-catalyst.");
    expect(out).toContain("Needs swr 2.3.0 or later: pnpm add swr@latest");
  });

  it("shows help without a terminal, and the version", async () => {
    expect((await cli([])).out).toContain("Usage:");
    expect((await cli(["-v"])).out).toBe(`${VERSION}\n`);
  });
});

describe("menu", () => {
  const DOWN = "\x1b[B";
  const UP = "\x1b[A";

  it("toggles with space and copies what is checked on enter", async () => {
    const { code, out } = await cli([], {
      keys: [DOWN, DOWN, " ", UP, " ", "\r"],
      tty: true,
    });
    expect(code).toBe(0);
    expect(copied()).not.toContain("resetCache");
    expect(copied()).not.toContain("mutateByGroup");
    expect(copied()).toContain("useCache");
    expect(out).toContain("\x1b[?25h");
  });

  it("does nothing on enter with nothing checked", async () => {
    const keys = [
      " ",
      DOWN,
      " ",
      DOWN,
      " ",
      DOWN,
      " ",
      DOWN,
      " ",
      "\r",
      " ",
      "\r",
    ];
    await cli(["add"], { keys, tty: true });
    expect(copied()).toEqual(["types", "extractSWRKey", "index"]);
  });

  it.each([
    ["Esc", "\x1b"],
    ["Ctrl+C", "\x03"],
  ])("%s cancels without writing", async (_, key) => {
    const { code, out } = await cli(["add"], { keys: [key], tty: true });
    expect(code).toBe(0);
    expect(existsSync(join(cwd, DIR))).toBe(false);
    expect(out).toContain("Cancelled");
    expect(out).toContain("\x1b[?25h");
  });
});

it("offers every function src/index.ts exports", () => {
  const index = readFileSync(
    new URL("../src/index.ts", import.meta.url),
    "utf8"
  );
  const exported = [...index.matchAll(/^export \{ (\w+) \}/gm)].map(
    ([, name]) => name
  );
  expect(exported.sort()).toEqual(Object.keys(FUNCTIONS).sort());
  expect(
    readdirSync(new URL("../src/utils", import.meta.url)).every(
      (name) => FILES[name]
    )
  ).toBe(true);
});

describe("review 2026-12-23", () => {
  const DOWN = "\x1b[B";
  it("add --force in the menu overwrites only what is checked", async () => {
    await cli(["add"]);
    editedFile("resetCache");
    await cli(["add", "--force"], { keys: [DOWN, DOWN, " ", "\r"], tty: true });
    expect(body("resetCache")).toContain("mine");
  });
  it("stops warning about an edited index once it has every export", async () => {
    await cli(["add", "resetCache"]);
    editedFile("index");
    const { out } = await cli(["add", "useCache"]);
    const line = out.match(/export \{ useCache \}.*/)[0];
    edit("index", (code) => `${code}${line}\n`);
    expect((await cli(["update"])).out).not.toContain("NOT UPDATED");
    expect((await cli(["status"])).code).toBe(0);
  });
  it("refuses files from a newer version", async () => {
    await cli(["add"]);
    fromOld("resetCache");
    edit("resetCache", (code) => code.replace("@0.9.0", "@99.0.0"));
    const before = readFileSync(file("resetCache"), "utf8");
    expect((await cli(["update"])).code).toBe(1);
    expect(readFileSync(file("resetCache"), "utf8")).toBe(before);
  });
  it.each([
    ["BOM", (code) => `\uFEFF${code}`, "="],
    ["use client above", (code) => `"use client";\n${code}`, "~"],
  ])("finds the header with %s", async (_, fn, symbol) => {
    await cli(["add"]);
    edit("useCache", fn);
    expect((await cli(["status"])).out).toContain(`${symbol} hooks/useCache`);
  });
  it.each([
    ["mutateMatching", '.join(", ")', '.join(",")'],
    ["extractSWRKey", "input[i] === '\"'", 'input[i] === "\'"'],
  ])("sees an edit inside a string of %s", async (id, from, to) => {
    await cli(["add"]);
    edit(id, (code) => code.replace(from, to));
    expect((await cli(["status"])).out).toContain(`~ utils/${id}`);
  });
  it("still reads the hash 1.0.0 wrote", async () => {
    await cli(["add", "extractSWRKey"]);
    writeFileSync(
      file("types"),
      "// swr-catalyst@1.0.0 23b044909a12\n\nexport type A = 'x, y';\n"
    );
    expect((await cli(["status"])).out).toContain("↑ types/index.ts");
  });
  it("updates the files a named one depends on", async () => {
    await cli(["add"]);
    fromOld("mutateById");
    fromOld("mutateMatching");
    await cli(["update", "mutateById"]);
    expect(body("mutateMatching")).not.toContain("// old");
  });
  it.each([
    [["add", "constructor"], 'Unknown function "constructor"'],
    [["update", "toString"], 'Unknown file "toString"'],
    [["add", "--dir="], "--dir needs a value"],
    [["add", "--force=yes"], "--force takes no value"],
    [["add", "--dir", "package.json"], "package.json is not a folder"],
  ])("%j", async (argv, message) => {
    const { code, out } = await cli(argv);
    expect(code).toBe(1);
    expect(out).toContain(message);
  });
});

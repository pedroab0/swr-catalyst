import { existsSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";

import { apply, FILES, FUNCTIONS, PACKAGE, plan, VERSION } from "./files.js";
import { createUi, pick } from "./ui.js";

const REPO = "https://github.com/pedroab0/swr-catalyst";
const COMMANDS = ["add", "update", "status"];
const HELP = `Usage: npx swr-catalyst@latest [command] [names...] [options]

Commands:
  add [function...]  Copy functions and the files they use (default)
  update [file...]   Update copied files you did not edit
  status             Show the state of each copied file

Options:
  --dir <path>   Destination (default: src/lib/swr-catalyst)
  --force        Overwrite edited files (only the named ones, if any)
  --dry-run      Show what would change, without writing
  -h, --help     Show this help
  -v, --version  Show the version

Functions: ${Object.keys(FUNCTIONS).join(", ")}
`;

class UsageError extends Error {}
const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
const quote = (arg) =>
  /^[\w@.,:/\\-]+$/.test(arg) ? arg : JSON.stringify(arg);
/** "-zzz" sorts a release after its prereleases. */
const rank = (v) => (v.includes("-") ? v : `${v}-zzz`);
const older = (a, b) =>
  rank(a).localeCompare(rank(b), "en", { numeric: true }) < 0;

function parse(argv) {
  try {
    return parseArgs({
      allowPositionals: true,
      args: argv,
      options: {
        dir: { type: "string" },
        "dry-run": { type: "boolean" },
        force: { type: "boolean" },
        help: { short: "h", type: "boolean" },
        version: { short: "v", type: "boolean" },
      },
    });
  } catch (error) {
    const option = error.message
      .match(/--[\w-]+|'(-[^' ]+)/)?.[0]
      .replace("'", "");
    if (/does not take/.test(error.message))
      throw new UsageError(`${option} takes no value. Run with --help.`);
    throw new UsageError(
      error.code === "ERR_PARSE_ARGS_UNKNOWN_OPTION"
        ? `Unknown option "${option}". Run with --help.`
        : `${option} needs a value. Run with --help.`
    );
  }
}

const findUp = (dir, file) =>
  existsSync(join(dir, file)) ||
  (dirname(dir) !== dir && findUp(dirname(dir), file));

/** Warnings only: nothing is installed for the user. */
function checkProject(cwd, ui) {
  const warn = (text) => ui.print(`${ui.yellow("▲")}  ${text}`, ui.row());
  if (!existsSync(join(cwd, "tsconfig.json"))) {
    warn(
      "The files are TypeScript. In a JavaScript project, use npm i swr-catalyst."
    );
  }
  let swr = "0";
  try {
    swr = createRequire(join(cwd, "package.json"))("swr/package.json").version;
  } catch {
    // Yarn PnP, or not installed yet: trust the dependency already declared.
    const { dependencies, peerDependencies } = JSON.parse(
      readFileSync(join(cwd, "package.json"), "utf8")
    );
    if (dependencies?.swr ?? peerDependencies?.swr) return;
  }
  if (older(swr, "2.3.0")) {
    const lock = [
      ["pnpm-lock.yaml", "pnpm add"],
      ["yarn.lock", "yarn add"],
      ["bun.lock", "bun add"],
      ["bun.lockb", "bun add"],
    ].find(([file]) => findUp(cwd, file));
    warn(`Needs swr 2.3.0 or later: ${lock?.[1] ?? "npm i"} swr@latest`);
  }
}

const STATUS = {
  absent: ["+", "green", () => `new in ${VERSION}`],
  current: ["=", "dim", () => "up to date"],
  edited: ["~", "dim", () => `edited by you, no changes in ${VERSION}`],
  foreign: ["!", "yellow", () => "not created by swr-catalyst"],
  news: ["!", "yellow", () => `edited by you, ${VERSION} has changes`],
  outdated: ["↑", "cyan", () => `${VERSION} available`],
};

function change(entry) {
  if (entry.state === "absent") return ["+", "green", ""];
  if (entry.write && entry.state === "outdated" && entry.from !== VERSION) {
    return ["↑", "cyan", `updated, ${entry.from} to ${VERSION}`];
  }
  if (entry.write)
    return [
      "↑",
      "cyan",
      entry.state === "outdated" ? "updated" : "overwritten",
    ];
  if (entry.state === "news")
    return ["!", "yellow", "NOT updated, you edited it"];
  if (entry.state === "foreign")
    return ["!", "yellow", "NOT updated, not created by swr-catalyst"];
}

function report(entries, { command, dirArg, dry, ui }) {
  const kept = entries.filter(
    (e) => !e.write && (e.state === "news" || e.state === "foreign")
  );
  const rows = entries.map((e) => [
    e,
    command === "status" ? STATUS[e.state] : change(e),
  ]);
  const shown = rows.filter(([, row]) => row);
  const width = Math.max(0, ...shown.map(([e]) => e.rel.length));
  for (const [e, [symbol, color, text]] of shown) {
    const note = typeof text === "function" ? text() : text;
    ui.print(
      ui.row(
        `${ui[color](symbol)} ${e.rel.padEnd(width)}  ${ui.dim(note)}`.trimEnd()
      )
    );
  }
  if (command === "status") return ui.print(`${ui.dim("└")}  ${ui.dim(REPO)}`);

  const same = rows.filter(([, row]) => !row).map(([e]) => e);
  const edited = same.filter((e) => e.state === "edited").length;
  if (same.length) {
    const yours = edited ? `, ${edited} with your edits` : "";
    ui.print(
      ui.row(`${ui.dim("=")} ${plural(same.length, "file")} up to date${yours}`)
    );
  }
  const written = entries.filter((e) => e.write).length;
  const verb = command === "add" ? "copied" : "updated";
  const summary = written
    ? `${plural(written, "file")} ${dry ? "would be " : ""}${verb}`
    : "Nothing to change";
  ui.print(ui.row(), `${ui.green("✔")}  ${summary}`);
  if (kept.length) warnKept(kept, dirArg, ui);
  else ui.print(`${ui.dim("└")}  ${ui.dim(REPO)}`);
}

/** Always the last block, so it is not lost in the scroll. */
function warnKept(kept, dirArg, ui) {
  const keptWidth = Math.max(...kept.map((e) => e.rel.length));
  const versions = kept.map((e) => e.from).filter((v) => v && v !== VERSION);
  const oldest = versions.reduce((a, b) => (older(b, a) ? b : a), versions[0]);
  const title = `${kept.length} ${kept.length === 1 ? "FILE WAS" : "FILES WERE"} NOT UPDATED`;
  const dirFlag = dirArg ? ` --dir ${quote(dirArg)}` : "";
  ui.print(
    ui.row(),
    `${ui.yellow("▲")}  ${ui.bold(ui.yellow(title))}`,
    ui.row()
  );
  for (const e of kept) {
    const name = e.rel.padEnd(keptWidth);
    if (e.state === "foreign")
      ui.print(ui.row(`${name}  not created by swr-catalyst`));
    else if (e.missing.length)
      ui.print(
        ui.row(`${name}  add:`),
        ...e.missing.map((line) => ui.row(`  ${line}`))
      );
    else ui.print(ui.row(`${name}  still on ${e.from}`));
  }
  ui.print(
    ui.row(),
    ui.row("They have your edits, so they were left as they are.")
  );
  if (oldest)
    ui.print(
      ui.row("See what changed:"),
      ui.row(`  ${REPO}/compare/v${oldest}...v${VERSION}`)
    );
  ui.print(
    ui.row(),
    ui.row("To update them:"),
    ui.row("1. Commit your changes"),
    ui.row(
      `2. npx swr-catalyst@latest update ${kept.map((e) => e.id).join(" ")}${dirFlag} --force`
    ),
    ui.row("3. Run git diff and put your edits back"),
    ui.dim("└")
  );
}

function validate({ command, cwd, dir, dirName, names }) {
  if (!COMMANDS.includes(command)) {
    throw new UsageError(`Unknown command "${command}". Run with --help.`);
  }
  if (!existsSync(join(cwd, "package.json"))) {
    throw new UsageError(
      "No package.json here. Run this from your project root."
    );
  }
  if (!dirName.trim()) {
    throw new UsageError("--dir needs a value. Run with --help.");
  }
  if (existsSync(dir) && !statSync(dir).isDirectory()) {
    throw new UsageError(`${dirName} is not a folder.`);
  }
  const known = command === "add" ? FUNCTIONS : FILES;
  for (const name of names) {
    if (!Object.hasOwn(known, name)) {
      const what = command === "add" ? "function" : "file";
      throw new UsageError(
        `Unknown ${what} "${name}". Available: ${Object.keys(known).join(", ")}`
      );
    }
    if (command === "update" && !existsSync(join(dir, FILES[name].rel))) {
      const hint = FUNCTIONS[name] ? ` ${name}` : "";
      throw new UsageError(`"${name}" is not in ${dirName}. Run add${hint}.`);
    }
  }
  if (
    command !== "add" &&
    !Object.values(FILES).some((f) => existsSync(join(dir, f.rel)))
  ) {
    throw new UsageError(`Nothing found in ${dirName}. Run add, or use --dir.`);
  }
}

/** Named functions, else the menu in a terminal, else all of them. `null` when cancelled. */
async function choose(names, { interactive, stdin, stdout, ui }) {
  if (names.length) return names;
  if (!interactive) return Object.keys(FUNCTIONS);
  const picked = await pick(stdin, stdout, {
    hint: "space toggles, enter confirms",
    options: Object.entries(FUNCTIONS),
    title: "What do you want to copy?",
  });
  if (picked) ui.print(ui.row());
  return picked;
}

async function main(argv, { cwd, stdin, stdout, ui }) {
  const { positionals, values } = parse(argv);
  if (values.version) {
    ui.print(VERSION);
    return 0;
  }
  const interactive = Boolean(stdin.isTTY && stdout.isTTY);
  const [command = interactive && !values.help ? "add" : undefined, ...names] =
    positionals;
  if (values.help || !command) {
    ui.print(HELP);
    return 0;
  }
  const dirName =
    values.dir ??
    (existsSync(join(cwd, "src"))
      ? "src/lib/swr-catalyst"
      : "lib/swr-catalyst");
  const dir = resolve(cwd, dirName);
  validate({ command, cwd, dir, dirName, names });

  ui.print(
    `${ui.cyan("◆")}  ${ui.bold(`swr-catalyst ${VERSION}`)}`,
    ui.row(ui.dim(PACKAGE.description.replace(/\.$/, ""))),
    ui.row()
  );
  if (command !== "status") checkProject(cwd, ui);

  const add =
    command === "add"
      ? await choose(names, { interactive, stdin, stdout, ui })
      : [];
  if (!add) {
    ui.print(
      ui.row(),
      `${ui.yellow("✖")}  Cancelled, nothing was copied`,
      ui.dim("└")
    );
    return 0;
  }
  const picked = add.length < Object.keys(FUNCTIONS).length ? add : [];
  const named = names.length ? names : picked;
  const force = values.force && (named.length ? named : true);
  const only = command === "status" && names.length ? names : undefined;
  const entries = plan(dir, { add, force, only });
  const newest = entries.find((e) => e.from && older(VERSION, e.from))?.from;
  if (newest) {
    throw new UsageError(
      `These files are from ${newest}, newer than this CLI (${VERSION}). Run npx swr-catalyst@latest ${command}.`
    );
  }
  const dry = command === "status" || values["dry-run"];
  try {
    if (!dry) apply(entries);
  } catch (error) {
    throw new Error(
      `${error.message}\n   Some files may be written. Fix this and run the same command again.`
    );
  }

  ui.print(
    `${ui.cyan("◇")}  ${ui.bold(dirName)}${values["dry-run"] ? ui.dim("  dry run, nothing written") : ""}`
  );
  report(entries, { command, dirArg: values.dir, dry, ui });
  const news = entries.some((e) => !["current", "edited"].includes(e.state));
  return command === "status" && news ? 1 : 0;
}

/** Runs the CLI against the given folder and streams. Resolves to the exit code. */
export async function run(argv, { cwd, stdin, stdout, stderr = stdout }) {
  const ui = createUi(stdout);
  try {
    return await main(argv, { cwd, stdin, stdout, ui });
  } catch (error) {
    const err = createUi(stderr);
    err.print(`${err.yellow("✖")}  ${error.message}`);
    return 1;
  }
}

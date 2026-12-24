import { emitKeypressEvents } from "node:readline";
import { styleText } from "node:util";

export function createUi(stdout) {
  // Decided here: on Node 22.0 styleText ignores its stream option and would color logs.
  const color = Boolean(stdout.isTTY && stdout.hasColors?.());
  const paint = (format) => (text) =>
    color ? styleText(format, text, { validateStream: false }) : text;
  const dim = paint("dim");
  return {
    bold: paint("bold"),
    cyan: paint("cyan"),
    dim,
    green: paint("green"),
    print: (...lines) =>
      stdout.write(lines.map((line) => `${line}\n`).join("")),
    /** A line on the left rail. */
    row: (text = "") => (text ? `${dim("│")}  ${text}` : dim("│")),
    yellow: paint("yellow"),
  };
}

/** Checkbox menu, everything checked. Resolves to the checked names, or `null` on Esc or Ctrl+C. */
export function pick(stdin, stdout, { hint, options, title }) {
  const ui = createUi(stdout);
  const checked = options.map(() => true);
  const width = Math.max(...options.map(([name]) => name.length));
  let cursor = 0;
  const draw = (active) =>
    options.map(([name, description], i) =>
      ui.row(
        `${active && i === cursor ? ui.cyan("›") : " "} ${checked[i] ? ui.green("◼") : ui.dim("◻")} ${name.padEnd(width)}  ${stdout.columns < 60 ? "" : ui.dim(description)}`
      )
    );
  const redraw = (active) => {
    stdout.write(`\x1b[${options.length}A\x1b[J`);
    ui.print(...draw(active));
  };

  ui.print(
    `${ui.cyan("◇")}  ${ui.bold(title)}  ${ui.dim(hint)}`,
    ...draw(true)
  );
  stdout.write("\x1b[?25l");
  emitKeypressEvents(stdin);
  stdin.setRawMode?.(true);
  stdin.resume();

  return new Promise((resolve) => {
    const done = (result) => {
      stdin.off("keypress", onKey);
      stdin.setRawMode?.(false);
      stdin.pause();
      redraw(false);
      stdout.write("\x1b[?25h");
      resolve(result);
    };
    const moves = { down: 1, up: options.length - 1 };
    const onKey = (_, key = {}) => {
      if (key.name === "escape" || (key.ctrl && key.name === "c")) {
        return done(null);
      }
      const chosen = options.filter((_, i) => checked[i]).map(([name]) => name);
      if (key.name === "return" && chosen.length) return done(chosen);
      if (key.name === "space") checked[cursor] = !checked[cursor];
      else if (moves[key.name])
        cursor = (cursor + moves[key.name]) % options.length;
      else return;
      redraw(true);
    };
    stdin.on("keypress", onKey);
  });
}

import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

// Node resolves the package by its own name (self-reference), through the "exports" field.
describe("package.json export", () => {
  it("can be required", () => {
    const require = createRequire(import.meta.url);
    expect(require("swr-catalyst/package.json").name).toBe("swr-catalyst");
  });

  it("can be imported as JSON", () => {
    const output = execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        'import pkg from "swr-catalyst/package.json" with { type: "json" }; console.log(pkg.name);',
      ],
      { cwd: import.meta.dirname, encoding: "utf8" }
    );
    expect(output.trim()).toBe("swr-catalyst");
  });
});

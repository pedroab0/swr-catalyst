import { sizeReport } from "./sizeReport.js";

it("compares each check with the base, including new and removed ones", () => {
  const base = [
    { name: "ESM", passed: true, size: 2940, sizeLimit: 4000 },
    { name: "UMD", passed: true, size: 3100, sizeLimit: 4000 },
    { name: "Same", passed: true, size: 500, sizeLimit: 600 },
  ];
  const head = [
    { name: "ESM", passed: true, size: 1618, sizeLimit: 2000 },
    { name: "Same", passed: true, size: 500, sizeLimit: 600 },
    { name: "CJS", passed: false, size: 2100, sizeLimit: 2000 },
  ];

  expect(sizeReport(base, head).split("\n").slice(4, 8)).toEqual([
    "| ESM | 1.62 kB | 2.00 kB | -45.0% |",
    "| Same | 500 B | 600 B | = |",
    "| ❌ CJS | 2.10 kB | 2.00 kB | new |",
    "| UMD | — | — | removed |",
  ]);
});

#!/usr/bin/env node
import { run } from "./run.js";

process.exitCode = await run(process.argv.slice(2), {
  cwd: process.cwd(),
  stderr: process.stderr,
  stdin: process.stdin,
  stdout: process.stdout,
});

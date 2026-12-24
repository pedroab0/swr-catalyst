#!/usr/bin/env node
import { run } from "./run.js";

// `| head` closes the pipe early; that is not an error.
process.stdout.on("error", (error) => {
  if (error.code !== "EPIPE") throw error;
});

process.exitCode = await run(process.argv.slice(2), {
  cwd: process.cwd(),
  stderr: process.stderr,
  stdin: process.stdin,
  stdout: process.stdout,
});

#!/usr/bin/env node
// The CLI the `pvl` executable (`bin/pvl.js`) loads: runs it against the real process.
import { runCli } from './cli/runCli.js';

void runCli(process.argv.slice(2), {
  cwd: process.cwd(),
  stdout: process.stdout,
  stderr: process.stderr,
}).then((exitCode) => {
  process.exitCode = exitCode;
});

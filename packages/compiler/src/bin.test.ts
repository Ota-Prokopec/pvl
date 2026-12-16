import { afterEach, describe, expect, it, vi } from 'vitest';

// Stands in for the CLI: exits with the number of arguments it was handed,
// or 9 when it got something but the process's own streams and cwd.
vi.mock(import('./cli/runCli.js'), () => ({
  runCli: vi.fn(async (argv, { cwd, stdout, stderr }) =>
    cwd === process.cwd() && stdout === process.stdout && stderr === process.stderr
      ? argv.length
      : 9,
  ),
}));

const { argv } = process;

afterEach(() => {
  process.argv = argv;
  process.exitCode = undefined;
  vi.resetModules();
});

/** Loads `bin.ts` with `process.argv` set to `args`, and waits for the CLI it runs to finish. */
const runBin = async (args: ReadonlyArray<string>): Promise<void> => {
  process.argv = [...args];
  await import('./bin.js');
  await vi.waitFor(() => {
    expect(process.exitCode).toBeDefined();
  });
};

describe('bin', () => {
  it("runs the CLI on the process's arguments past node and the script, and exits with its code", async () => {
    await runBin(['/usr/bin/node', '/repo/node_modules/.bin/pvl', 'compile', '--strict']);

    expect(process.exitCode).toBe(2);
  });

  it('runs the CLI on no argument when the process got none', async () => {
    await runBin(['/usr/bin/node', '/repo/node_modules/.bin/pvl']);

    expect(process.exitCode).toBe(0);
  });

  // N/A: wrong types, `undefined`, `null`, numbers, collections, special keys and objects, because `process.argv` is always an array of strings and the bin takes no other input.
  // N/A: non-ASCII and very long strings, because the bin hands the arguments on without reading them; `runCli`'s tests cover them.
});

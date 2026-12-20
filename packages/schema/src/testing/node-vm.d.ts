// The one `node:vm` function the unit tests build a value from another realm
// with, declared here so the package needn't take `@types/node`, whose
// globals `src/` must not reach for.
declare module 'node:vm' {
  /**
   * Runs `code` in a new realm and returns its completion value.
   *
   * @internal
   */
  export function runInNewContext(code: string): unknown;
}

// The one `node:vm` function the tests build a value from another realm with,
// declared here so the package needn't take `@types/node`, whose globals
// `src/` must not reach for.
declare module 'node:vm' {
  export function runInNewContext(code: string): unknown;
}

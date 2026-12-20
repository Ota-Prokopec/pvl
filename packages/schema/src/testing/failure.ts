// The failure Result a schema's unit test expects, written out as plain data
// so `toEqual` compares the Issue's code, message and path.

/**
 * The failure Result holding one Issue; a root `path` is `undefined`.
 *
 * @internal
 */
export const failure = (
  code: string,
  message: string,
  path?: ReadonlyArray<PropertyKey>,
): { issues: Array<{ code: string; message: string; path?: ReadonlyArray<PropertyKey> }> } => ({
  issues: [{ code, message, path }],
});

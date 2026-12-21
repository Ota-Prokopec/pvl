// The failure Result a schema's unit test expects, written out as plain data
// so `toEqual` compares the Issue's code, message and path.
import type { IssueCode } from '../issue/enums.js';
import type { Issue } from '../issue/issue.js';
import type { Result } from '../result.js';

/** The failure Result holding one Issue; a root `path` is `undefined`. */
export const failure = (code: IssueCode, message: string, path?: Issue['path']): Result<never> => ({
  issues: [{ code, message, path }],
});

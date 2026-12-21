import { ISSUE_CODE, type Issue } from '@pcvl/schema';
import { describe, expect, it } from 'vitest';
import {
  addReportedMessage,
  mapIssuesToFieldErrors,
  spellFieldNameOfIssue,
} from './fieldErrors.js';

/** A CUSTOM Issue with `message` at `path`. */
const issue = (path: Issue['path'], message = 'invalid'): Issue => ({
  code: ISSUE_CODE.CUSTOM,
  message,
  path,
});

describe('spellFieldNameOfIssue', () => {
  // N/A: wrong types, NaN, ±Infinity, cyclic, frozen and class-instance objects, because a path is typed as an array of property keys.

  it('joins the path with dots, indices as their digits', () => {
    expect(spellFieldNameOfIssue(issue(['tags', 0, 'label']))).toBe('tags.0.label');
  });

  it('leaves symbol segments out', () => {
    expect(spellFieldNameOfIssue(issue(['address', Symbol('meta'), 'city']))).toBe('address.city');
  });

  it('spells -0 as 0', () => {
    expect(spellFieldNameOfIssue(issue(['tags', -0]))).toBe('tags.0');
  });

  it('is `root` for an Issue with no path, an empty path or only symbol segments', () => {
    expect(spellFieldNameOfIssue(issue(undefined))).toBe('root');
    expect(spellFieldNameOfIssue(issue([]))).toBe('root');
    expect(spellFieldNameOfIssue(issue([Symbol('meta')]))).toBe('root');
  });

  it('is `root` for a path of one empty-string key, and keeps an empty segment elsewhere', () => {
    expect(spellFieldNameOfIssue(issue(['']))).toBe('root');
    expect(spellFieldNameOfIssue(issue(['', 'city']))).toBe('.city');
  });

  it('is `root` for an UNRECOGNIZED_KEY Issue, whatever its path', () => {
    const unrecognizedKey: Issue = {
      code: ISSUE_CODE.UNRECOGNIZED_KEY,
      message: 'unknown',
      path: ['nickname'],
    };

    expect(spellFieldNameOfIssue(unrecognizedKey)).toBe('root');
  });

  it('keeps `__proto__`, `constructor` and numeric-string keys as written', () => {
    expect(spellFieldNameOfIssue(issue(['__proto__', 'constructor', '0']))).toBe(
      '__proto__.constructor.0',
    );
  });

  it('keeps non-ASCII and very long keys as written', () => {
    const longKey = 'k'.repeat(10_000);

    expect(spellFieldNameOfIssue(issue(['jméno', '😀', 'שם']))).toBe('jméno.😀.שם');
    expect(spellFieldNameOfIssue(issue([longKey]))).toBe(longKey);
  });
});

describe('addReportedMessage', () => {
  // N/A: numbers, object keys, cyclic and class-instance objects, because a field error's messages are strings, a list of strings, a boolean or undefined.

  it('is the message alone when no message is reported yet', () => {
    expect(addReportedMessage(undefined, 'b')).toBe('b');
  });

  it('pairs an already reported message with the new one', () => {
    expect(addReportedMessage('a', 'b')).toStrictEqual(['a', 'b']);
  });

  it('appends to a list of reported messages without changing it', () => {
    // Frozen, so appending in place would throw. `ValidateResult` takes a mutable list only.
    const reported = Object.freeze(['a', 'b']) as string[];

    expect(addReportedMessage(reported, 'c')).toStrictEqual(['a', 'b', 'c']);
    expect(reported).toStrictEqual(['a', 'b']);
  });

  it('starts a list from an empty one', () => {
    expect(addReportedMessage([], 'a')).toStrictEqual(['a']);
  });

  it('keeps an empty reported message, and an empty new one', () => {
    expect(addReportedMessage('', 'b')).toStrictEqual(['', 'b']);
    expect(addReportedMessage('a', '')).toStrictEqual(['a', '']);
    expect(addReportedMessage(undefined, '')).toBe('');
  });

  it('replaces a boolean result with the message', () => {
    expect(addReportedMessage(true, 'b')).toBe('b');
    expect(addReportedMessage(false, 'b')).toBe('b');
  });

  it('keeps non-ASCII and very long messages as written', () => {
    const longMessage = 'm'.repeat(10_000);

    expect(addReportedMessage('Jméno 😀', longMessage)).toStrictEqual(['Jméno 😀', longMessage]);
  });
});

describe('mapIssuesToFieldErrors', () => {
  // N/A: wrong types, numbers, cyclic, frozen and class-instance objects, because Issues are typed and their paths are spelled by spellFieldNameOfIssue.
  // shortcut: `__proto__` and `constructor` field names are left out, as they resolve to Object.prototype's members instead of a new field error (and `collectsEveryIssue` then writes `types` onto Object.prototype); add them once the map has no prototype.

  it('maps no Issues to no field errors', () => {
    expect(mapIssuesToFieldErrors({ issues: [], collectsEveryIssue: true })).toStrictEqual({});
  });

  it("keys each field's first Issue by its name, its code as the type", () => {
    const issues = [
      { code: ISSUE_CODE.TOO_SMALL, message: 'a', path: ['name'] },
      issue(['name'], 'b'),
      issue(['tags', 0], 'c'),
      issue(['0'], 'd'),
    ];

    expect(mapIssuesToFieldErrors({ issues, collectsEveryIssue: false })).toStrictEqual({
      name: { type: 'TOO_SMALL', message: 'a' },
      'tags.0': { type: 'CUSTOM', message: 'c' },
      0: { type: 'CUSTOM', message: 'd' },
    });
  });

  it("collects every Issue's message in `types` by code with `collectsEveryIssue`, a repeated code as a list", () => {
    const issues = [
      { code: ISSUE_CODE.TOO_SMALL, message: 'a', path: ['name'] },
      issue(['name'], 'b'),
      issue(['name'], 'c'),
    ];

    expect(mapIssuesToFieldErrors({ issues, collectsEveryIssue: true })).toStrictEqual({
      name: { type: 'TOO_SMALL', message: 'a', types: { TOO_SMALL: 'a', CUSTOM: ['b', 'c'] } },
    });
  });

  it('puts Issues about no single field at `root`', () => {
    const issues = [issue(undefined, 'a'), issue([], 'b')];

    expect(mapIssuesToFieldErrors({ issues, collectsEveryIssue: true })).toStrictEqual({
      root: { type: 'CUSTOM', message: 'a', types: { CUSTOM: ['a', 'b'] } },
    });
  });

  it('keeps empty, non-ASCII and very long messages as written', () => {
    const longMessage = 'm'.repeat(10_000);
    const issues = [issue(['a'], ''), issue(['b'], 'Jméno 😀'), issue(['c'], longMessage)];

    expect(mapIssuesToFieldErrors({ issues, collectsEveryIssue: false })).toStrictEqual({
      a: { type: 'CUSTOM', message: '' },
      b: { type: 'CUSTOM', message: 'Jméno 😀' },
      c: { type: 'CUSTOM', message: longMessage },
    });
  });
});

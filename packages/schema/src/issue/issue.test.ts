import { describe, expect, it } from 'vitest';
import { ISSUE_CODE } from './enums.js';
import { Issue, replaceEmptyIssueMessage } from './issue.js';

describe('replaceEmptyIssueMessage', () => {
  it('keeps a message', () => {
    expect(replaceEmptyIssueMessage('too short')).toBe('too short');
  });

  it("replaces undefined with 'Invalid type'", () => {
    expect(replaceEmptyIssueMessage(undefined)).toBe('Invalid type');
  });

  it("replaces an empty string with 'Invalid type'", () => {
    expect(replaceEmptyIssueMessage('')).toBe('Invalid type');
  });

  it('keeps a blank message, which is not empty', () => {
    expect(replaceEmptyIssueMessage(' ')).toBe(' ');
  });

  it('keeps a message spelling a falsy value', () => {
    expect(replaceEmptyIssueMessage('0')).toBe('0');
    expect(replaceEmptyIssueMessage('false')).toBe('false');
  });

  it('keeps a non-ASCII and a very long message whole', () => {
    const long = 'é'.repeat(10_000);
    expect(replaceEmptyIssueMessage('Příliš krátké 📏 – קצר מדי')).toBe(
      'Příliš krátké 📏 – קצר מדי',
    );
    expect(replaceEmptyIssueMessage(long)).toBe(long);
  });

  // N/A: wrong types and `null`, because the message is typed `string | undefined` and no untyped boundary reaches it.
  // N/A: NaN, the infinities, -0 and off-by-one boundaries, because it takes no number.
  // N/A: collections, special keys, cyclic, frozen and class-instance objects, because it takes no object.
});

describe('Issue', () => {
  it('carries its code, message and path', () => {
    const issue = new Issue(ISSUE_CODE.TOO_SMALL, ['user', 'name'], 'too short');
    expect(issue.code).toBe('TOO_SMALL');
    expect(issue.message).toBe('too short');
    expect(issue.path).toEqual(['user', 'name']);
  });

  it('leaves the path undefined for a failure at the root', () => {
    expect(new Issue(ISSUE_CODE.INVALID_TYPE, [], 'm').path).toBeUndefined();
  });

  it('keeps a path of one key', () => {
    expect(new Issue(ISSUE_CODE.INVALID_TYPE, [0], 'm').path).toEqual([0]);
  });

  it("reports 'Invalid type' when the message is missing or empty", () => {
    expect(new Issue(ISSUE_CODE.CUSTOM, []).message).toBe('Invalid type');
    expect(new Issue(ISSUE_CODE.CUSTOM, [], undefined).message).toBe('Invalid type');
    expect(new Issue(ISSUE_CODE.CUSTOM, [], '').message).toBe('Invalid type');
  });

  it('accepts every Issue code', () => {
    for (const code of Object.values(ISSUE_CODE)) {
      expect(new Issue(code, [], 'm').code).toBe(code);
    }
  });

  it('keeps a path of special keys, numbers and symbols as given', () => {
    const key = Symbol('key');
    const path = ['__proto__', 'constructor', '0', '', 0, -0, Number.NaN, key];
    const issue = new Issue(ISSUE_CODE.INVALID_TYPE, path, 'm');
    expect(issue.path).toEqual(path);
    expect(Object.is(issue.path?.[5], -0)).toBe(true);
  });

  it('keeps the path array it was given, frozen or not', () => {
    const path = Object.freeze(['a']);
    expect(new Issue(ISSUE_CODE.INVALID_TYPE, path, 'm').path).toBe(path);
  });

  it('is equal to a plain object of its three fields', () => {
    expect(new Issue(ISSUE_CODE.TOO_BIG, ['a'], 'too long')).toEqual({
      code: 'TOO_BIG',
      message: 'too long',
      path: ['a'],
    });
  });

  it('keeps a non-ASCII and a very long message and key whole', () => {
    const long = 'é'.repeat(10_000);
    const issue = new Issue(ISSUE_CODE.CUSTOM, [long, 'jméno 🐴'], 'Příliš krátké 📏');
    expect(issue.message).toBe('Příliš krátké 📏');
    expect(issue.path).toEqual([long, 'jméno 🐴']);
    expect(new Issue(ISSUE_CODE.CUSTOM, [], long).message).toBe(long);
  });

  // N/A: wrong types and `null`, because every parameter is typed and only the library constructs an Issue.
  // N/A: NaN, the infinities and off-by-one boundaries, because it compares no number (a number in the path is kept as it is).
  // N/A: cyclic and class-instance objects, because it takes no object but the path array.
});

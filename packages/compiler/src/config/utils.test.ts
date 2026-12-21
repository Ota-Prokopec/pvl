import { ISSUE_CODE, Issue } from '@pcvl/schema';
import { describe, expect, it } from 'vitest';
import { Diagnostic } from '../diagnostics/diagnostic.js';
import { DIAGNOSTIC_CODE, SEVERITY } from '../diagnostics/enums.js';
import {
  createConfigFileUnreadableDiagnostic,
  definedOnlyKeys,
  getInvalidConfigDiagnostics,
  isMissingFileError,
  parseSettingsFile,
} from './utils.js';

const FILE = '/repo/pvlconfig.json' as const;

/** Each diagnostic as a plain object, so `toStrictEqual` compares its fields alone. */
const plain = (diagnostics: ReadonlyArray<Diagnostic>): object[] =>
  diagnostics.map((diagnostic) => ({ ...diagnostic }));

/** An INVALID_TYPE Issue at `path`; one at the root, its path left empty, has the path `undefined`. */
const issue = (path: ReadonlyArray<PropertyKey>, message = 'Expected a string'): Issue =>
  new Issue(ISSUE_CODE.INVALID_TYPE, path, message);

/** An error as Node's fs throws it, with its `code`. */
const fsError = (code: string): Error => Object.assign(new Error(code), { code });

describe('definedOnlyKeys', () => {
  it('drops the keys set to undefined and keeps the rest in order', () => {
    expect(
      definedOnlyKeys({ destination: 'out', rootDir: undefined, strict: false }),
    ).toStrictEqual({
      destination: 'out',
      strict: false,
    });
  });

  it('keeps every falsy value but undefined', () => {
    expect(
      definedOnlyKeys({
        empty: '',
        zero: 0,
        negativeZero: -0,
        nan: Number.NaN,
        no: false,
        none: null,
      }),
    ).toStrictEqual({
      empty: '',
      zero: 0,
      negativeZero: -0,
      nan: Number.NaN,
      no: false,
      none: null,
    });
  });

  it('keeps the infinities', () => {
    expect(
      definedOnlyKeys({ high: Number.POSITIVE_INFINITY, low: Number.NEGATIVE_INFINITY }),
    ).toStrictEqual({ high: Number.POSITIVE_INFINITY, low: Number.NEGATIVE_INFINITY });
  });

  it('returns an empty object for an empty one, or one with only undefined values', () => {
    expect(definedOnlyKeys({})).toStrictEqual({});
    expect(definedOnlyKeys({ include: undefined })).toStrictEqual({});
  });

  it('keeps empty arrays, objects, Sets and Maps as values', () => {
    const value = { include: [], nested: {}, set: new Set(), map: new Map() };
    expect(definedOnlyKeys(value)).toStrictEqual(value);
  });

  it('keeps `constructor` and numeric-string keys as own keys', () => {
    expect(definedOnlyKeys({ constructor: 'c', 0: 'zero' })).toStrictEqual({
      0: 'zero',
      constructor: 'c',
    });
  });

  it('keeps an own `__proto__` key without changing the prototype', () => {
    const record = JSON.parse('{ "__proto__": { "polluted": true }, "a": 1 }') as object;
    const result = definedOnlyKeys(record);
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
    expect(Object.keys(result)).toEqual(['__proto__', 'a']);
  });

  it('reads a frozen object into a new, unfrozen one', () => {
    const result = definedOnlyKeys(Object.freeze({ a: 1, b: undefined }));
    expect(result).toStrictEqual({ a: 1 });
    expect(Object.isFrozen(result)).toBe(false);
  });

  it("reads only a class instance's own enumerable fields, into a plain object", () => {
    class Settings {
      public rootDir = 'src';
      public destination: string | undefined = undefined;
      public describe(): string {
        return this.rootDir;
      }
    }
    expect(definedOnlyKeys(new Settings())).toStrictEqual({ rootDir: 'src' });
  });

  it('copies a cyclic value as it is, without walking it', () => {
    const cyclic: { self?: unknown } = {};
    cyclic.self = cyclic;
    expect(definedOnlyKeys({ cyclic }).cyclic).toBe(cyclic);
  });

  it('keeps non-ASCII and very long keys and values', () => {
    const long = 'k'.repeat(10_000);
    expect(definedOnlyKeys({ složka: 'výstup 📁', [long]: long })).toStrictEqual({
      složka: 'výstup 📁',
      [long]: long,
    });
  });

  // N/A: wrong types, `undefined` and `null` as the record, because the parameter is typed `object` and every caller passes the overrides object.
});

describe('isMissingFileError', () => {
  it('is true for an Error with the code ENOENT', () => {
    expect(isMissingFileError(fsError('ENOENT'))).toBe(true);
  });

  it('is false for an Error with another code', () => {
    expect(isMissingFileError(fsError('EACCES'))).toBe(false);
    expect(isMissingFileError(fsError('EISDIR'))).toBe(false);
    expect(isMissingFileError(fsError(''))).toBe(false);
    expect(isMissingFileError(fsError('enoent'))).toBe(false);
  });

  it('is false for an Error without a code', () => {
    expect(isMissingFileError(new Error('ENOENT'))).toBe(false);
  });

  it('is false for a non-Error, even one carrying the code', () => {
    expect(isMissingFileError({ code: 'ENOENT' })).toBe(false);
    expect(isMissingFileError('ENOENT')).toBe(false);
    expect(isMissingFileError(Object.create(null) as object)).toBe(false);
  });

  it('is false for undefined and null', () => {
    expect(isMissingFileError(undefined)).toBe(false);
    expect(isMissingFileError(null)).toBe(false);
  });

  it('is false for numbers, NaN and the infinities', () => {
    expect(isMissingFileError(0)).toBe(false);
    expect(isMissingFileError(-0)).toBe(false);
    expect(isMissingFileError(Number.NaN)).toBe(false);
    expect(isMissingFileError(Number.POSITIVE_INFINITY)).toBe(false);
    expect(isMissingFileError(Number.NEGATIVE_INFINITY)).toBe(false);
  });

  it('is false for empty values and collections', () => {
    expect(isMissingFileError('')).toBe(false);
    expect(isMissingFileError([])).toBe(false);
    expect(isMissingFileError({})).toBe(false);
    expect(isMissingFileError(new Set())).toBe(false);
    expect(isMissingFileError(new Map())).toBe(false);
  });

  it('is true for a frozen Error subclass with the code ENOENT', () => {
    expect(
      isMissingFileError(
        Object.freeze(Object.assign(new TypeError('missing'), { code: 'ENOENT' })),
      ),
    ).toBe(true);
  });

  it('reads a code set on the prototype, as `in` does', () => {
    const error = Object.create(fsError('ENOENT')) as Error;
    expect(isMissingFileError(error)).toBe(true);
  });

  // N/A: `__proto__` and numeric-string keys, cyclic objects, non-ASCII and very long strings, because only an Error's `code` is read, and compared to one literal.
});

describe('parseSettingsFile', () => {
  it('returns the config of a valid file, with no diagnostic', () => {
    expect(
      parseSettingsFile(
        FILE,
        '{ "$schema": "./node_modules/@pcvl/compiler/json-schema", "include": ["a/**/*.ts"], "rootDir": "src", "destination": "out", "tsconfig": "tsconfig.app.json", "emit": false, "tty": false, "strict": true, "json": true }',
      ),
    ).toStrictEqual({
      diagnostics: [],
      config: {
        $schema: './node_modules/@pcvl/compiler/json-schema',
        include: ['a/**/*.ts'],
        rootDir: 'src',
        destination: 'out',
        tsconfig: 'tsconfig.app.json',
        emit: false,
        tty: false,
        strict: true,
        json: true,
      },
    });
  });

  it('returns an empty config for an empty object', () => {
    expect(parseSettingsFile(FILE, '{}')).toStrictEqual({ diagnostics: [], config: {} });
  });

  it('keeps empty strings and an empty include', () => {
    expect(parseSettingsFile(FILE, '{ "include": [], "rootDir": "" }')).toStrictEqual({
      diagnostics: [],
      config: { include: [], rootDir: '' },
    });
  });

  it('keeps non-ASCII and very long values', () => {
    const long = 'a'.repeat(10_000);
    expect(
      parseSettingsFile(FILE, JSON.stringify({ destination: 'výstup/📁/מסלול', rootDir: long })),
    ).toStrictEqual({ diagnostics: [], config: { destination: 'výstup/📁/מסלול', rootDir: long } });
  });

  it('reports CONFIG_UNREADABLE for text that is not JSON', () => {
    const { diagnostics, config } = parseSettingsFile(FILE, '{');
    expect(config).toBeUndefined();
    expect(plain(diagnostics)).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.CONFIG_UNREADABLE,
        severity: SEVERITY.ERROR,
        message: expect.stringMatching(
          /^Can't read the config file: it is not valid JSON \(.+\)\.$/,
        ),
        file: FILE,
      },
    ]);
  });

  it('reports CONFIG_UNREADABLE for an empty file', () => {
    expect(
      plain(parseSettingsFile(FILE, '').diagnostics).map(({ code }: { code?: string }) => code),
    ).toEqual([DIAGNOSTIC_CODE.CONFIG_UNREADABLE]);
  });

  it.each([['null'], ['[]'], ['"src"'], ['1'], ['true']])(
    'reports INVALID_CONFIG for %s, which is not an object',
    (text) => {
      const { diagnostics, config } = parseSettingsFile(FILE, text);
      expect(config).toBeUndefined();
      expect(plain(diagnostics)).toStrictEqual([
        {
          code: DIAGNOSTIC_CODE.INVALID_CONFIG,
          severity: SEVERITY.ERROR,
          message: expect.stringMatching(/^The config must be a JSON object: .+\.$/),
          file: FILE,
        },
      ]);
    },
  );

  it.each([
    ['rootDir', '{ "rootDir": 1 }'],
    ['rootDir', '{ "rootDir": null }'],
    ['emit', '{ "emit": "false" }'],
    ['strict', '{ "strict": 0 }'],
    ['include', '{ "include": "src/**/*.ts" }'],
    ['include.1', '{ "include": ["a.ts", 2] }'],
  ])('reports INVALID_CONFIG naming `%s` for a wrongly typed setting', (key, text) => {
    expect(plain(parseSettingsFile(FILE, text).diagnostics)).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.INVALID_CONFIG,
        severity: SEVERITY.ERROR,
        message: expect.stringMatching(
          new RegExp(`^Invalid setting \`${key.replace('.', '\\.')}\`: .+\\.$`),
        ),
        file: FILE,
      },
    ]);
  });

  it('reports one INVALID_CONFIG per wrong setting', () => {
    expect(
      parseSettingsFile(FILE, '{ "rootDir": 1, "json": "yes" }').diagnostics.map(
        ({ message }) => message,
      ),
    ).toEqual([
      expect.stringMatching(/^Invalid setting `rootDir`: /),
      expect.stringMatching(/^Invalid setting `json`: /),
    ]);
  });

  it.each([['"watch"'], ['"__proto__"'], ['"constructor"'], ['"0"'], ['"složka"']])(
    'reports INVALID_CONFIG for the unknown key %s',
    (key) => {
      const { diagnostics, config } = parseSettingsFile(FILE, `{ ${key}: true }`);
      expect(config).toBeUndefined();
      expect(diagnostics.map(({ code }) => code)).toEqual([DIAGNOSTIC_CODE.INVALID_CONFIG]);
    },
  );

  // N/A: NaN, the infinities and -0, because JSON can't spell them: `NaN` is a parse error, which the not-JSON case covers.
  // N/A: cyclic, frozen and class-instance objects, because JSON.parse only builds fresh plain objects.
  // N/A: wrong types, `undefined` and `null` for `file` and `text`, because both are typed strings the resolver read; the untyped boundary is the text's contents, covered above.
});

describe('getInvalidConfigDiagnostics', () => {
  it('names the setting of a file, with the file', () => {
    expect(plain(getInvalidConfigDiagnostics([issue(['rootDir'])], FILE))).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.INVALID_CONFIG,
        severity: SEVERITY.ERROR,
        message: 'Invalid setting `rootDir`: Expected a string.',
        file: FILE,
      },
    ]);
  });

  it('names an override without a file, and has no `file` key', () => {
    expect(plain(getInvalidConfigDiagnostics([issue(['destination'])], undefined))).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.INVALID_CONFIG,
        severity: SEVERITY.ERROR,
        message: 'Invalid override `destination`: Expected a string.',
      },
    ]);
  });

  it('joins a nested path with dots, numbers included', () => {
    expect(getInvalidConfigDiagnostics([issue(['include', 0])], FILE)[0]?.message).toBe(
      'Invalid setting `include.0`: Expected a string.',
    );
  });

  it('says the config must be an object for an Issue at the root', () => {
    expect(getInvalidConfigDiagnostics([issue([], 'Expected an object')], FILE)[0]?.message).toBe(
      'The config must be a JSON object: Expected an object.',
    );
  });

  it('returns no diagnostic for no Issue', () => {
    expect(getInvalidConfigDiagnostics([], FILE)).toEqual([]);
  });

  it('spells `__proto__`, `constructor`, numeric-string and symbol keys as they are', () => {
    expect(
      getInvalidConfigDiagnostics(
        [issue(['__proto__']), issue(['constructor']), issue(['0']), issue([Symbol('key')])],
        FILE,
      ).map(({ message }) => message),
    ).toEqual([
      'Invalid setting `__proto__`: Expected a string.',
      'Invalid setting `constructor`: Expected a string.',
      'Invalid setting `0`: Expected a string.',
      'Invalid setting `Symbol(key)`: Expected a string.',
    ]);
  });

  it("keeps a non-ASCII and a very long message whole, and an empty one as the Issue's default", () => {
    const long = 'm'.repeat(10_000);
    expect(
      getInvalidConfigDiagnostics(
        [issue(['a'], ''), issue(['b'], 'Špatně 🚫'), issue(['c'], long)],
        FILE,
      ).map(({ message }) => message),
    ).toEqual([
      'Invalid setting `a`: Invalid type.',
      'Invalid setting `b`: Špatně 🚫.',
      `Invalid setting \`c\`: ${long}.`,
    ]);
  });

  it('reads a frozen array of Issues', () => {
    expect(getInvalidConfigDiagnostics(Object.freeze([issue(['tty'])]), FILE)).toHaveLength(1);
  });

  it('keeps an empty file name as the file', () => {
    expect(getInvalidConfigDiagnostics([issue(['tty'])], '')[0]?.file).toBe('');
  });

  // N/A: wrong types and `null`, because Issues come typed from `@pcvl/schema`'s `validate`, never from an untyped boundary.
  // N/A: numbers as the key beyond `include.0`, cyclic and class-instance objects, because a path holds only property keys.
});

describe('createConfigFileUnreadableDiagnostic', () => {
  it('reports CONFIG_UNREADABLE with the reason and the file', () => {
    expect({
      ...createConfigFileUnreadableDiagnostic(FILE, 'EACCES: permission denied'),
    }).toStrictEqual({
      code: DIAGNOSTIC_CODE.CONFIG_UNREADABLE,
      severity: SEVERITY.ERROR,
      message: "Can't read the config file: EACCES: permission denied.",
      file: FILE,
    });
  });

  it('keeps an empty reason and an empty file', () => {
    expect({ ...createConfigFileUnreadableDiagnostic('', '') }).toStrictEqual({
      code: DIAGNOSTIC_CODE.CONFIG_UNREADABLE,
      severity: SEVERITY.ERROR,
      message: "Can't read the config file: .",
      file: '',
    });
  });

  it('keeps a non-ASCII and a very long reason whole', () => {
    const long = 'r'.repeat(10_000);
    expect(createConfigFileUnreadableDiagnostic(FILE, 'nelze číst 📁').message).toBe(
      "Can't read the config file: nelze číst 📁.",
    );
    expect(createConfigFileUnreadableDiagnostic(FILE, long).message).toBe(
      `Can't read the config file: ${long}.`,
    );
  });

  // N/A: wrong types, `undefined` and `null`, because both parameters are typed strings built by the resolver.
  // N/A: numbers, collections, special keys and objects, because it takes only strings.
});

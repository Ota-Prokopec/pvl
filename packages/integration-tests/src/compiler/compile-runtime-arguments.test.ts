// How a Compiled Schema evaluates its Runtime Arguments, compared with the
// interpreted path: once, where each is written, in its own scope.
import * as path from 'node:path';
import type { Schema } from '@pcvl/schema';
import { describe, expect, it } from 'vitest';
import { compileProject, configJson, createFixture, schemaFile } from '../testing/fixture.js';
import { validateCapturingThrow } from '../testing/results.js';

// A scanned file whose Runtime Arguments count their evaluations, or are
// names a top-level const of the same name is shadowed by, or read `this`.
const RUNTIME_ARGUMENTS_FILE = schemaFile(
  [
    'export const counts = { getMax: 0, getMin: 0, getLabel: 0, getKind: 0, getList: 0, getWhen: 0 };',
    'const getMax = (): number => { counts.getMax++; return 3; };',
    'const getMin = (): number => { counts.getMin++; return 1; };',
    "const getLabel = (): string => { counts.getLabel++; return 'translated'; };",
    "const getKind = (): string => { counts.getKind++; return 'not a'; };",
    'export const makeLabel = () => pvl.compile(pvl.string({ message: getLabel() }).min(2));',
    "const kind = pvl.literal('a', { message: getKind() });",
    'export const getKindSchema = () => pvl.compile(kind.optional());',
    "const getList = (): string => { counts.getList++; return 'not a list'; };",
    'const tags = pvl.array(pvl.string(), { message: getList() });',
    'export const makeTags = () => pvl.compile(pvl.object({ tags }, { message: getList() }));',
    "const getWhen = (): string => { counts.getWhen++; return 'not then'; };",
    'const when = pvl.date({ message: getWhen() });',
    'export const makeWhen = () =>',
    '  pvl.compile(pvl.object({ when, tags: pvl.set(pvl.string(), { message: getWhen() }), error: pvl.instance(Error, { message: getWhen() }) }));',
    'const base = pvl.string().max(getMax());',
    'export const user = pvl.compile(base);',
    'export const getUser = () => pvl.compile(base.min(getMin()));',
    'const MIN = 3;',
    'export const makeName = (MIN: number) => pvl.compile(pvl.string().min(MIN));',
    'export const makeTag = () => {',
    '  const MIN = 5;',
    '  return pvl.compile(pvl.string().min(MIN));',
    '};',
    "const message = 'top-level message';",
    'export const makeTitle = (message: string) => pvl.compile(pvl.string().min(1, { message }));',
    'const MAX = 3;',
    'const capped = pvl.string().max(MAX);',
    'export const makeCapped = (MAX: number) => pvl.compile(capped);',
    'export class Limits {',
    '  max = 2;',
    '  schema = pvl.compile(pvl.string().max(this.max));',
    '}',
  ].join('\n'),
);

type RuntimeArgumentsModule = {
  counts: Readonly<Record<string, number>>;
  user: Pick<Schema<unknown>, 'validate'>;
  getUser: () => Pick<Schema<unknown>, 'validate'>;
  makeName: (min: number) => Pick<Schema<unknown>, 'validate'>;
  makeTag: () => Pick<Schema<unknown>, 'validate'>;
  makeTitle: (message: string) => Pick<Schema<unknown>, 'validate'>;
  makeCapped: (max: number) => Pick<Schema<unknown>, 'validate'>;
  makeLabel: () => Pick<Schema<unknown>, 'validate'>;
  getKindSchema: () => Pick<Schema<unknown>, 'validate'>;
  makeTags: () => Pick<Schema<unknown>, 'validate'>;
  makeWhen: () => Pick<Schema<unknown>, 'validate'>;
  Limits: new () => { schema: Pick<Schema<unknown>, 'validate'> };
};

// A scanned file whose Issue options are a const the call names, which an
// export changes after the Schema is built.
const CONST_OPTIONS_FILE = schemaFile(
  [
    "const OPTIONS = { message: 'too long' };",
    'export const user = pvl.compile(pvl.string().max(3, OPTIONS));',
    'export const renameMessage = (): void => {',
    "  OPTIONS.message = 'way too long';",
    '};',
  ].join('\n'),
);

type ConstOptionsModule = {
  user: Pick<Schema<unknown>, 'validate'>;
  renameMessage: () => void;
};

// A scanned file whose call names a const declared after it, so loading it
// reads the const before it is initialized.
const CONST_DECLARED_LATER_FILE = schemaFile(
  [
    '// @ts-expect-error: `MAX` is read before it is declared',
    'export const early = pvl.compile(pvl.string().max(MAX));',
    'const MAX = 3;',
  ].join('\n'),
);

// A scanned file whose call names a const that reads itself, so loading it
// reads the const before it is initialized, though compiling it never
// follows the const.
const SELF_REFERENCING_CONST_FILE = schemaFile(
  [
    '// @ts-expect-error: `options` reads itself',
    'const options = { message: options };',
    'export const limited = pvl.compile(pvl.string().max(3, options));',
  ].join('\n'),
);

// A scanned file whose `.default()` values count their evaluations, or are
// an array an export mutates after the Schema is built.
const DEFAULTS_FILE = schemaFile(
  [
    'export const counts = { getRole: 0 };',
    "const getRole = (): string => { counts.getRole++; return 'guest'; };",
    'export const makeRole = () => pvl.compile(pvl.string().default(getRole()));',
    "const TAGS = ['a'];",
    'export const tags = pvl.compile(pvl.array(pvl.string()).default(TAGS));',
    "export const addTag = (): void => { TAGS.push('b'); };",
  ].join('\n'),
);

type DefaultsModule = {
  counts: Readonly<Record<string, number>>;
  makeRole: () => Pick<Schema<unknown>, 'validate'>;
  tags: Pick<Schema<unknown>, 'validate'>;
  addTag: () => void;
};

// A scanned file whose date bounds are Dates an export moves after the
// Schema is built.
const DATE_BOUNDS_FILE = schemaFile(
  [
    'const EARLIEST = new Date(1000);',
    'const LATEST = new Date(2000);',
    'export const window = pvl.compile(pvl.date().min(EARLIEST).max(LATEST).exact(LATEST));',
    'export const moveBounds = (): void => {',
    '  EARLIEST.setTime(3000);',
    '  LATEST.setTime(4000);',
    '};',
  ].join('\n'),
);

type DateBoundsModule = {
  window: Pick<Schema<unknown>, 'validate'>;
  moveBounds: () => void;
};

/** What the compiled and the interpreted `window` both make of `value`, asserted alike. */
const describeBothWindows = (
  compiled: DateBoundsModule,
  interpreted: DateBoundsModule,
  value: unknown,
): unknown => {
  const result = validateCapturingThrow(compiled.window, value);
  expect(result).toStrictEqual(validateCapturingThrow(interpreted.window, value));
  return result;
};

// A scanned file whose pvl.instance() class is a call, counted.
const INSTANCE_CLASS_FILE = schemaFile(
  [
    'export class Point {}',
    'export let classReads = 0;',
    'const readClass = (): typeof Point => {',
    '  classReads++;',
    '  return Point;',
    '};',
    'export const point = pvl.compile(pvl.instance(readClass()));',
  ].join('\n'),
);

type InstanceClassModule = {
  Point: new () => object;
  classReads: number;
  point: Pick<Schema<unknown>, 'validate'>;
};

// A scanned file whose object's { message } is written between its shape
// and a Shape Method, each Runtime Argument logging its evaluation.
const SHAPE_METHOD_FILE = schemaFile(
  [
    'export const evaluated: string[] = [];',
    'const log = <T>(name: string, value: T): T => {',
    '  evaluated.push(name);',
    '  return value;',
    '};',
    'export const user = pvl.compile(',
    "  pvl.object({ name: pvl.string().min(log('min', 1)) }, { message: log('message', 'not a user') })",
    "    .extend({ age: pvl.number().max(log('max', 150)) }),",
    ');',
  ].join('\n'),
);

type ShapeMethodModule = {
  evaluated: ReadonlyArray<string>;
  user: Pick<Schema<unknown>, 'validate'>;
};

describe('runCompilation(): Runtime Arguments', () => {
  it('evaluates each one once, where it is written, and binds each name in its own scope, as the interpreted path does', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/schemas/runtime.ts': RUNTIME_ARGUMENTS_FILE,
    });
    const payload = await compileProject({ cwd: root });
    const interpreted = (await import(
      path.join(root, 'src/schemas/runtime.ts')
    )) as RuntimeArgumentsModule;
    const compiled = (await import(
      path.join(root, '.pvl/schemas/runtime.ts')
    )) as RuntimeArgumentsModule;

    expect(payload.diagnostics).toEqual([]);
    for (const module of [interpreted, compiled]) {
      module.getUser();
      module.getUser();
      module.makeLabel();
      module.makeLabel();
      module.getKindSchema();
      module.getKindSchema();
      module.makeTags();
      module.makeTags();
      module.makeWhen();
      module.makeWhen();
    }
    expect(compiled.counts).toStrictEqual(interpreted.counts);
    expect(compiled.counts).toStrictEqual({
      getMax: 1,
      getMin: 2,
      getLabel: 2,
      getKind: 1,
      getList: 3,
      getWhen: 5,
    });
    for (const value of [
      '',
      'a',
      'ab',
      'abc',
      'abcd',
      'abcde',
      'abcdef',
      1,
      { tags: 1 },
      { when: new Date(Number.NaN), tags: 1, error: 1 },
    ]) {
      for (const [interpretedSchema, compiledSchema] of [
        [interpreted.user, compiled.user],
        [interpreted.getUser(), compiled.getUser()],
        [interpreted.makeName(4), compiled.makeName(4)],
        [interpreted.makeTag(), compiled.makeTag()],
        [interpreted.makeTitle('custom'), compiled.makeTitle('custom')],
        [interpreted.makeCapped(5), compiled.makeCapped(5)],
        [new interpreted.Limits().schema, new compiled.Limits().schema],
        [interpreted.makeLabel(), compiled.makeLabel()],
        [interpreted.getKindSchema(), compiled.getKindSchema()],
        [interpreted.makeTags(), compiled.makeTags()],
        [interpreted.makeWhen(), compiled.makeWhen()],
      ] as const) {
        expect(validateCapturingThrow(compiledSchema, value)).toStrictEqual(
          validateCapturingThrow(interpretedSchema, value),
        );
      }
    }
  });

  it('reads a const a method argument names where it is written: what it holds once changed, and nothing before it is declared', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/schemas/options.ts': CONST_OPTIONS_FILE,
      'src/schemas/late.ts': CONST_DECLARED_LATER_FILE,
      'src/schemas/cycle.ts': SELF_REFERENCING_CONST_FILE,
    });
    const payload = await compileProject({ cwd: root });

    expect(payload.diagnostics).toEqual([]);
    const interpreted = (await import(
      path.join(root, 'src/schemas/options.ts')
    )) as ConstOptionsModule;
    const compiled = (await import(
      path.join(root, '.pvl/schemas/options.ts')
    )) as ConstOptionsModule;
    interpreted.renameMessage();
    compiled.renameMessage();
    expect(validateCapturingThrow(compiled.user, 'abcd')).toStrictEqual(
      validateCapturingThrow(interpreted.user, 'abcd'),
    );
    expect(validateCapturingThrow(compiled.user, 'abcd')).toMatchObject({
      result: { issues: [{ message: 'way too long' }] },
    });
    await expect(import(path.join(root, 'src/schemas/late.ts'))).rejects.toThrow(ReferenceError);
    await expect(import(path.join(root, '.pvl/schemas/late.ts'))).rejects.toThrow(ReferenceError);
    await expect(import(path.join(root, 'src/schemas/cycle.ts'))).rejects.toThrow(ReferenceError);
    await expect(import(path.join(root, '.pvl/schemas/cycle.ts'))).rejects.toThrow(ReferenceError);
  });

  it(".default()'s value is evaluated once, where it is written, and read on every call, as the interpreted path does", async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/schemas/defaults.ts': DEFAULTS_FILE,
    });
    const payload = await compileProject({ cwd: root });
    const interpreted = (await import(
      path.join(root, 'src/schemas/defaults.ts')
    )) as DefaultsModule;
    const compiled = (await import(path.join(root, '.pvl/schemas/defaults.ts'))) as DefaultsModule;

    expect(payload.diagnostics).toEqual([]);
    for (const module of [interpreted, compiled]) {
      const role = module.makeRole();
      role.validate(undefined);
      role.validate(undefined);
      module.addTag();
    }
    expect(compiled.counts).toStrictEqual({ getRole: 1 });
    expect(interpreted.counts).toStrictEqual({ getRole: 1 });
    expect(validateCapturingThrow(compiled.tags, undefined)).toStrictEqual(
      validateCapturingThrow(interpreted.tags, undefined),
    );
    expect(compiled.tags.validate(undefined)).toStrictEqual({ value: ['a', 'b'] });
  });

  it("reads a date Constraint's bound each time it validates, as the interpreted path does", async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/schemas/dates.ts': DATE_BOUNDS_FILE,
    });
    const payload = await compileProject({ cwd: root });
    const interpreted = (await import(path.join(root, 'src/schemas/dates.ts'))) as DateBoundsModule;
    const compiled = (await import(path.join(root, '.pvl/schemas/dates.ts'))) as DateBoundsModule;

    expect(payload.diagnostics).toEqual([]);
    expect(describeBothWindows(compiled, interpreted, new Date(2000))).toMatchObject({
      result: {
        value: new Date(2000),
      },
    });
    expect(describeBothWindows(compiled, interpreted, new Date(999))).toMatchObject({
      result: {
        issues: [
          { code: 'TOO_SMALL', message: 'Date is too early' },
          { code: 'INVALID_VALUE', message: 'Date is not the expected date' },
        ],
      },
    });
    interpreted.moveBounds();
    compiled.moveBounds();
    expect(describeBothWindows(compiled, interpreted, new Date(4000))).toMatchObject({
      result: {
        value: new Date(4000),
      },
    });
    expect(describeBothWindows(compiled, interpreted, new Date(4001))).toMatchObject({
      result: {
        issues: [
          { code: 'TOO_BIG', message: 'Date is too late' },
          { code: 'INVALID_VALUE', message: 'Date is not the expected date' },
        ],
      },
    });
  });

  it("evaluates an object's { message } before the Shape Methods chained onto it, and keeps it, as the interpreted path does", async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/schemas/user.ts': SHAPE_METHOD_FILE,
    });
    const payload = await compileProject({ cwd: root });
    const interpreted = (await import(path.join(root, 'src/schemas/user.ts'))) as ShapeMethodModule;
    const compiled = (await import(path.join(root, '.pvl/schemas/user.ts'))) as ShapeMethodModule;

    expect(payload.diagnostics).toEqual([]);
    expect(compiled.evaluated).toStrictEqual(['min', 'message', 'max']);
    expect(compiled.evaluated).toStrictEqual(interpreted.evaluated);
    for (const value of ['x', { name: '', age: 200 }]) {
      expect(validateCapturingThrow(compiled.user, value)).toStrictEqual(
        validateCapturingThrow(interpreted.user, value),
      );
    }
    expect(compiled.user.validate('x').issues?.[0]?.message).toBe('not a user');
  });

  it("evaluates pvl.instance()'s class once, where it is written, as the interpreted path does", async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/schemas/point.ts': INSTANCE_CLASS_FILE,
    });
    const payload = await compileProject({ cwd: root });
    const interpreted = (await import(
      path.join(root, 'src/schemas/point.ts')
    )) as InstanceClassModule;
    const compiled = (await import(
      path.join(root, '.pvl/schemas/point.ts')
    )) as InstanceClassModule;

    expect(payload.diagnostics).toEqual([]);
    expect(compiled.classReads).toBe(1);
    const instance = new compiled.Point();
    expect(compiled.point.validate(instance)).toStrictEqual({ value: instance });
    expect(compiled.classReads).toBe(1);
    expect(validateCapturingThrow(compiled.point, {})).toStrictEqual(
      validateCapturingThrow(interpreted.point, {}),
    );
  });
});

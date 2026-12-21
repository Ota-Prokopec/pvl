import { describe, expect, it } from 'vitest';
import { ISSUE_CODE } from '../issue/enums.js';
import { Issue } from '../issue/issue.js';
import { MODIFIER_TAG } from '../modifiers/enums.js';
import type { Modifier, ModifierShape } from '../modifiers/modifiers.js';
import type { Result } from '../result.js';
import { samplesExcept, samplesOf } from '../testing/samples.js';
import { assertSuccess } from '../testing/assertSuccess.js';
import type { PreModifiersResult } from '../types.js';
import { InterpretedSchema } from './interpretedSchema.js';

// The smallest concrete schema: its type check accepts a string.
class TextSchema extends InterpretedSchema<string> {
  _checkType(value: unknown, path: ReadonlyArray<PropertyKey>): Result<string> {
    return typeof value === 'string'
      ? { value }
      : {
          issues: [
            new Issue(ISSUE_CODE.INVALID_TYPE, path, this._pickBaseCheckMessage('Expected text')),
          ],
        };
  }
}

// Modifiers built for the pipeline's tests, each named by what its `fn` returns.
const replaceWith = (
  value: unknown,
  tags?: Modifier<unknown, unknown>['tags'],
): Modifier<unknown, unknown> => ({ fn: () => ({ value }), tags });

const reject = (
  message: string,
  tags?: Modifier<unknown, unknown>['tags'],
): Modifier<unknown, unknown> => ({
  fn: (_, path) => ({ issues: [new Issue(ISSUE_CODE.CUSTOM, path, message)] }),
  tags,
});

const pass = (tags?: Modifier<unknown, unknown>['tags']): Modifier<unknown, unknown> => ({
  fn: () => null,
  tags,
});

// A modifier that appends `suffix` to the string it is handed.
const append = (
  suffix: string,
  tags?: Modifier<unknown, unknown>['tags'],
): Modifier<unknown, unknown> => ({
  fn: (value) => ({ value: `${String(value)}${suffix}` }),
  tags,
});

const issue = (
  message: string,
  path?: ReadonlyArray<PropertyKey>,
): { code: string; message: string; path?: ReadonlyArray<PropertyKey> } => ({
  code: 'CUSTOM',
  message,
  path,
});

const withPre = (schema: TextSchema, ...modifiers: Array<Modifier<unknown, unknown>>): TextSchema =>
  modifiers.reduce((current, modifier) => current['_withPreModifier'](modifier), schema);

const withPost = (
  schema: TextSchema,
  ...modifiers: Array<Modifier<unknown, unknown>>
): TextSchema =>
  modifiers.reduce((current, modifier) => current['_withPostModifier'](modifier), schema);

// Two modifier factories, each identified by its own function.
const exclaim: ModifierShape = () => ({ ...append('!'), shape: exclaim });
const question: ModifierShape = () => ({ ...append('?'), shape: question });

const state = (
  value: unknown,
  issues: ReadonlyArray<Issue> = [],
  shortCircuited = false,
): PreModifiersResult => ({ value, issues, shortCircuited });

describe('InterpretedSchema', () => {
  describe('constructor', () => {
    it('builds a schema with no modifier and no factory message', () => {
      const schema = new TextSchema();
      expect(schema.validate('a')).toEqual({ value: 'a' });
      expect(schema.validate(1)).toEqual({
        issues: [{ code: 'INVALID_TYPE', message: 'Expected text', path: undefined }],
      });
      expect(schema._standalone).toBe(false);
    });

    it("hands its options' message to the base check", () => {
      expect(new TextSchema({ message: 'Name it' }).validate(1).issues?.[0]?.message).toBe(
        'Name it',
      );
    });

    // N/A: wrong types, numbers, collections, special keys and objects, because it only stores its typed options.
  });

  describe('_pickBaseCheckMessage', () => {
    it("returns the factory's message over the default", () => {
      expect(new TextSchema({ message: 'Name it' })['_pickBaseCheckMessage']('Expected text')).toBe(
        'Name it',
      );
    });

    it('returns the default without options, with no message and with an undefined one', () => {
      expect(new TextSchema()['_pickBaseCheckMessage']('Expected text')).toBe('Expected text');
      expect(new TextSchema({})['_pickBaseCheckMessage']('Expected text')).toBe('Expected text');
      expect(new TextSchema({ message: undefined })['_pickBaseCheckMessage']('Expected text')).toBe(
        'Expected text',
      );
    });

    it("keeps an empty factory message, which the Issue then replaces with 'Invalid type'", () => {
      const schema = new TextSchema({ message: '' });
      expect(schema['_pickBaseCheckMessage']('Expected text')).toBe('');
      expect(schema.validate(1).issues?.[0]?.message).toBe('Invalid type');
    });

    it('returns an empty default when nothing replaces it', () => {
      expect(new TextSchema()['_pickBaseCheckMessage']('')).toBe('');
    });

    it('keeps a non-ASCII and a very long message whole', () => {
      const long = 'é'.repeat(10_000);
      expect(new TextSchema({ message: 'Zadej jméno 🐴' })['_pickBaseCheckMessage']('x')).toBe(
        'Zadej jméno 🐴',
      );
      expect(new TextSchema({ message: long })['_pickBaseCheckMessage']('x')).toBe(long);
    });

    // N/A: wrong types and `null`, because both messages are typed strings.
    // N/A: numbers, collections, special keys and objects, because it takes only strings.
  });

  describe("'~standard'", () => {
    it('describes a version 1 Standard Schema of this vendor', () => {
      const standard = new TextSchema()['~standard'];
      expect(standard.version).toBe(1);
      expect(standard.vendor).toBe('@pcvl/schema');
      expect(standard.types).toBeUndefined();
    });

    it('validates as validate() does', () => {
      const schema = withPost(new TextSchema(), reject('no'));
      expect(schema['~standard'].validate('a')).toEqual(schema.validate('a'));
      expect(schema['~standard'].validate(undefined)).toEqual(schema.validate(undefined));
    });

    it('hands back a new object on every read', () => {
      const schema = new TextSchema();
      expect(schema['~standard']).not.toBe(schema['~standard']);
    });

    // N/A: wrong values, because it takes no argument; its validate is validate()'s.
  });

  describe('validate', () => {
    it.each(samplesOf('empty string', 'string', 'non-ASCII string', 'very long string'))(
      'hands back the %s the type check accepts',
      (_, value) => {
        expect(new TextSchema().validate(value)).toEqual({ value });
      },
    );

    it.each(
      samplesExcept(
        'empty string',
        'string',
        'numeric string',
        'non-ASCII string',
        'very long string',
      ),
    )('reports the type check’s Issue at the root path for %s', (_, value) => {
      expect(new TextSchema().validate(value)).toEqual({
        issues: [{ code: 'INVALID_TYPE', message: 'Expected text', path: undefined }],
      });
    });

    it('runs the modifiers', () => {
      expect(withPre(new TextSchema(), append('!')).validate('a')).toEqual({ value: 'a!' });
    });
  });

  describe('standalone', () => {
    it('hands back a marked copy that validates the same', () => {
      const schema = withPost(new TextSchema(), reject('no'));
      const marked = schema.standalone();
      expect(marked).not.toBe(schema);
      expect(marked).toBeInstanceOf(TextSchema);
      expect(marked._standalone).toBe(true);
      expect(marked.validate('a')).toEqual({ issues: [issue('no')] });
    });

    it('leaves the schema it was called on unmarked', () => {
      const schema = new TextSchema();
      schema.standalone();
      expect(schema._standalone).toBe(false);
    });

    it('stays marked when called again and on every later copy', () => {
      const marked = new TextSchema().standalone();
      expect(marked.standalone()._standalone).toBe(true);
      expect(marked['_withPreModifier'](pass())._standalone).toBe(true);
    });

    // N/A: wrong values, because it takes no argument.
  });

  describe('_validate', () => {
    it('reports every Issue at the path it is given', () => {
      const key = Symbol('key');
      const path = ['__proto__', 'constructor', '0', 0, key];
      expect(new TextSchema()._validate(1, path)).toEqual({
        issues: [{ code: 'INVALID_TYPE', message: 'Expected text', path }],
      });
    });

    it('runs the pre-modifiers, the type check and the post-modifiers in that order', () => {
      const schema = withPost(withPre(new TextSchema(), append('1')), append('2'));
      expect(schema._validate('a', [])).toEqual({ value: 'a12' });
    });

    it('hands the type check the value the pre-modifiers replaced', () => {
      expect(withPre(new TextSchema(), replaceWith('x'))._validate(1, [])).toEqual({ value: 'x' });
    });

    it("reports the pre-modifiers' Issues before a failed type check's, and runs no post-modifier", () => {
      const schema = withPost(withPre(new TextSchema(), reject('pre')), reject('post'));
      expect(schema._validate(1, [])).toEqual({
        issues: [issue('pre'), { code: 'INVALID_TYPE', message: 'Expected text', path: undefined }],
      });
    });

    it("keeps the pre-modifiers' Issues and runs the post-modifiers once the type check passes", () => {
      const schema = withPost(withPre(new TextSchema(), reject('pre')), reject('post'));
      expect(schema._validate('a', [])).toEqual({ issues: [issue('pre'), issue('post')] });
    });

    it('skips the type check once a pre-modifier short-circuits', () => {
      const schema = withPre(new TextSchema(), replaceWith(7, [MODIFIER_TAG.SHORT_CIRCUIT]));
      expect(schema._validate('a', [])).toEqual({ value: 7 });
    });

    it.each(samplesExcept())('hands back %s a short-circuit accepted as it is', (_, value) => {
      const schema = withPre(new TextSchema(), {
        tags: [MODIFIER_TAG.SHORT_CIRCUIT],
        fn: (current) => ({ value: current }),
      });
      expect(Object.is(assertSuccess(schema._validate(value, [])), value)).toBe(true);
    });

    it('throws what a modifier throws', () => {
      const schema = withPost(new TextSchema(), {
        fn: () => {
          throw new RangeError('boom');
        },
      });
      expect(() => schema._validate('a', [])).toThrow(RangeError);
    });
  });

  describe('_runPreModifiers', () => {
    it('hands the value back untouched with no modifier', () => {
      expect(new TextSchema()['_runPreModifiers']('a', [])).toEqual(state('a'));
    });

    it('goes on past a null, collects Issues and replaces the value, in chain order', () => {
      const schema = withPre(new TextSchema(), pass(), reject('first'), append('1'), append('2'));
      expect(schema['_runPreModifiers']('a', ['k'])).toEqual(
        state('a12', [new Issue(ISSUE_CODE.CUSTOM, ['k'], 'first')]),
      );
    });

    it('stops at a short-circuiting value, keeping the Issues before it', () => {
      const schema = withPre(
        new TextSchema(),
        reject('first'),
        replaceWith('x', [MODIFIER_TAG.SHORT_CIRCUIT]),
        reject('never'),
      );
      expect(schema['_runPreModifiers']('a', [])).toEqual(
        state('x', [new Issue(ISSUE_CODE.CUSTOM, [], 'first')], true),
      );
    });

    it('does not short-circuit on a tagged modifier’s null or Issues', () => {
      const schema = withPre(
        new TextSchema(),
        pass([MODIFIER_TAG.SHORT_CIRCUIT]),
        reject('tagged', [MODIFIER_TAG.SHORT_CIRCUIT]),
        append('!'),
      );
      expect(schema['_runPreModifiers']('a', [])).toEqual(
        state('a!', [new Issue(ISSUE_CODE.CUSTOM, [], 'tagged')]),
      );
    });

    it('short-circuits on an undefined value', () => {
      const schema = withPre(
        new TextSchema(),
        replaceWith(undefined, [MODIFIER_TAG.SHORT_CIRCUIT]),
      );
      expect(schema['_runPreModifiers']('a', [])).toEqual(state(undefined, [], true));
    });

    it.each(samplesExcept())('hands %s through untouched with no modifier', (_, value) => {
      expect(Object.is(new TextSchema()['_runPreModifiers'](value, []).value, value)).toBe(true);
    });
  });

  describe('_runPostModifiers', () => {
    it('hands the value back with no modifier and no Issue', () => {
      expect(new TextSchema()['_runPostModifiers'](state('a'), [])).toEqual({ value: 'a' });
    });

    it('hands back the Issues it was handed with no modifier', () => {
      const first = new Issue(ISSUE_CODE.CUSTOM, [], 'first');
      expect(new TextSchema()['_runPostModifiers'](state('a', [first]), [])).toEqual({
        issues: [first],
      });
    });

    it('goes on past a null, collects every Issue and replaces the value, in chain order', () => {
      const schema = withPost(new TextSchema(), pass(), append('1'), reject('a'), reject('b'));
      expect(schema['_runPostModifiers'](state('x'), ['k'])).toEqual({
        issues: [issue('a', ['k']), issue('b', ['k'])],
      });
      expect(
        withPost(new TextSchema(), append('1'), append('2'))['_runPostModifiers'](state('x'), []),
      ).toEqual({ value: 'x12' });
    });

    it('runs only the modifiers tagged to run after a short-circuit once one has', () => {
      const schema = withPost(
        new TextSchema(),
        reject('skipped'),
        append('!', [MODIFIER_TAG.RUNS_AFTER_SHORT_CIRCUIT]),
      );
      expect(schema['_runPostModifiers'](state('a', [], true), [])).toEqual({ value: 'a!' });
    });

    it('skips a modifier requiring every check passed once an Issue is collected', () => {
      const schema = withPost(
        new TextSchema(),
        reject('first'),
        append('!', [MODIFIER_TAG.REQUIRES_ALL_PASSED]),
      );
      expect(schema['_runPostModifiers'](state('a'), [])).toEqual({ issues: [issue('first')] });
    });

    it('skips a modifier requiring every check passed after an Issue it was handed', () => {
      const schema = withPost(new TextSchema(), append('!', [MODIFIER_TAG.REQUIRES_ALL_PASSED]));
      const first = new Issue(ISSUE_CODE.CUSTOM, [], 'first');
      expect(schema['_runPostModifiers'](state('a', [first]), [])).toEqual({ issues: [first] });
    });

    it('runs a modifier requiring every check passed when none failed', () => {
      const schema = withPost(new TextSchema(), append('!', [MODIFIER_TAG.REQUIRES_ALL_PASSED]));
      expect(schema['_runPostModifiers'](state('a'), [])).toEqual({ value: 'a!' });
    });

    it('collects from a modifier tagged to run after a short-circuit', () => {
      const schema = withPost(
        new TextSchema(),
        reject('after', [MODIFIER_TAG.RUNS_AFTER_SHORT_CIRCUIT]),
      );
      expect(schema['_runPostModifiers'](state(null, [], true), [])).toEqual({
        issues: [issue('after')],
      });
    });

    it.each(samplesExcept())('hands %s through untouched with no modifier', (_, value) => {
      expect(
        Object.is(assertSuccess(new TextSchema()['_runPostModifiers'](state(value), [])), value),
      ).toBe(true);
    });
  });

  // `_checkType` is abstract: each schema class's own test walks its type check.

  describe('_clone', () => {
    it('hands back a different schema of the same class that validates the same', () => {
      const schema = withPost(new TextSchema({ message: 'Name it' }), append('!'));
      const clone = schema['_clone']();
      expect(clone).not.toBe(schema);
      expect(Object.getPrototypeOf(clone)).toBe(TextSchema.prototype);
      expect(clone.validate('a')).toEqual({ value: 'a!' });
      expect(clone.validate(1).issues?.[0]?.message).toBe('Name it');
    });

    it('keeps the clone apart: a modifier added to it does not reach the original', () => {
      const schema = new TextSchema();
      schema['_clone']()['_withPreModifier'](append('!'));
      expect(schema.validate('a')).toEqual({ value: 'a' });
    });

    it('copies a frozen schema into an unfrozen one', () => {
      const clone = (Object.freeze(new TextSchema()) as TextSchema)['_clone']();
      expect(Object.isFrozen(clone)).toBe(false);
    });

    // N/A: wrong values, because it takes no argument.
  });

  describe('_withPreModifier', () => {
    it('hands back a copy with the modifier appended, the original unchanged', () => {
      const schema = withPre(new TextSchema(), append('1'));
      const next = schema['_withPreModifier'](append('2'));
      expect(next).not.toBe(schema);
      expect(next.validate('a')).toEqual({ value: 'a12' });
      expect(schema.validate('a')).toEqual({ value: 'a1' });
    });

    it('runs the modifier before the type check', () => {
      expect(withPre(new TextSchema(), replaceWith(1)).validate('a').issues?.[0]?.code).toBe(
        'INVALID_TYPE',
      );
    });

    // N/A: wrong values, because the modifier is typed and its `fn` decides what it accepts.
  });

  describe('_withPostModifier', () => {
    it('hands back a copy with the modifier appended, the original unchanged', () => {
      const schema = withPost(new TextSchema(), append('1'));
      const next = schema['_withPostModifier'](append('2'));
      expect(next.validate('a')).toEqual({ value: 'a12' });
      expect(schema.validate('a')).toEqual({ value: 'a1' });
    });

    it('runs the modifier after the type check', () => {
      expect(withPost(new TextSchema(), replaceWith(1)).validate('a')).toEqual({ value: 1 });
      expect(withPost(new TextSchema(), replaceWith('a')).validate(1).issues?.[0]?.code).toBe(
        'INVALID_TYPE',
      );
    });

    // N/A: wrong values, because the modifier is typed and its `fn` decides what it accepts.
  });

  describe('_withoutModifier', () => {
    it('removes every pre- and post-modifier built by the shape, keeping the rest in order', () => {
      const schema = withPost(
        withPre(new TextSchema(), exclaim(), question(), append('1')),
        exclaim(),
        append('2'),
      );
      expect(schema['_withoutModifier'](exclaim).validate('a')).toEqual({ value: 'a?12' });
    });

    it('leaves the original unchanged', () => {
      const schema = withPre(new TextSchema(), exclaim());
      schema['_withoutModifier'](exclaim);
      expect(schema.validate('a')).toEqual({ value: 'a!' });
    });

    it('keeps every modifier when none has the shape, a shapeless one included', () => {
      const schema = withPre(new TextSchema(), question(), append('1'));
      const next = schema['_withoutModifier'](exclaim);
      expect(next).not.toBe(schema);
      expect(next.validate('a')).toEqual({ value: 'a?1' });
    });

    it('hands back a copy of a schema with no modifier', () => {
      expect(new TextSchema()['_withoutModifier'](exclaim).validate('a')).toEqual({ value: 'a' });
    });

    // N/A: wrong values, because the shape is a typed function compared by identity.
  });
});

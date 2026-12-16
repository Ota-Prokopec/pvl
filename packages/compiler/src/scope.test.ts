import { describe, expect, it } from 'vitest';
import { Scope } from './scope.js';

describe('Scope', () => {
  describe('nextField', () => {
    it('numbers fields from 0, one more each call', () => {
      const scope = new Scope();
      expect([scope.nextField(), scope.nextField(), scope.nextField()]).toEqual([
        'field0',
        'field1',
        'field2',
      ]);
    });

    it('counts apart from the locals and the composites', () => {
      const scope = new Scope();
      scope.nextLocal('time');
      scope.nextCompositeLocals();
      expect(scope.nextField()).toBe('field0');
    });

    it('starts again from 0 in a new Scope', () => {
      new Scope().nextField();
      expect(new Scope().nextField()).toBe('field0');
    });

    // N/A: wrong types, `undefined`, `null`, numbers, strings, collections, special keys and objects, because it takes no argument.
  });

  describe('nextLocal', () => {
    it('numbers each local across every name', () => {
      const scope = new Scope();
      expect([scope.nextLocal('time'), scope.nextLocal('probe'), scope.nextLocal('time')]).toEqual([
        'time0',
        'probe1',
        'time2',
      ]);
    });

    it('counts apart from the fields and the composites', () => {
      const scope = new Scope();
      scope.nextField();
      scope.nextCompositeLocals();
      expect(scope.nextLocal('time')).toBe('time0');
    });

    it('returns the bare number for an empty name', () => {
      expect(new Scope().nextLocal('')).toBe('0');
    });

    it('keeps a name ending in a digit as written', () => {
      expect(new Scope().nextLocal('a1')).toBe('a10');
    });

    it('keeps a name spelling a special key as written', () => {
      const scope = new Scope();
      expect([
        scope.nextLocal('__proto__'),
        scope.nextLocal('constructor'),
        scope.nextLocal('0'),
      ]).toEqual(['__proto__0', 'constructor1', '02']);
    });

    it('keeps a non-ASCII and a very long name whole', () => {
      const scope = new Scope();
      const long = 'a'.repeat(10_000);
      expect(scope.nextLocal('čas')).toBe('čas0');
      expect(scope.nextLocal(long)).toBe(`${long}1`);
    });

    // N/A: wrong types, `undefined` and `null`, because `name` is typed and comes from the compiler's own code, never an untyped boundary.
    // N/A: numbers, collections, cyclic, frozen and class-instance objects, because it takes only a string.
  });

  describe('nextCompositeLocals', () => {
    it("names the first composite's locals with 1", () => {
      expect(new Scope().nextCompositeLocals()).toStrictEqual({
        input: 'input1',
        output: 'output1',
        index: 'index1',
        element: 'element1',
        path: 'path1',
      });
    });

    it('names each next composite with the next number', () => {
      const scope = new Scope();
      scope.nextCompositeLocals();
      expect(scope.nextCompositeLocals()).toStrictEqual({
        input: 'input2',
        output: 'output2',
        index: 'index2',
        element: 'element2',
        path: 'path2',
      });
    });

    it('counts apart from the fields and the locals', () => {
      const scope = new Scope();
      scope.nextField();
      scope.nextLocal('time');
      expect(scope.nextCompositeLocals().input).toBe('input1');
    });

    // N/A: wrong types, `undefined`, `null`, numbers, strings, collections, special keys and objects, because it takes no argument.
  });
});

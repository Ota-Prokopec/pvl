import * as vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { Frame } from '../frame/frame.js';
import { Scope } from '../scope.js';
import { UNDEFINEDNESS } from '../spelledType/enums.js';
import { expectIssuesAsInterpreted, interpret } from '../testing/emitted.js';
import { SAMPLES } from '../testing/samples.js';
import { readSchema } from '../testing/schema.js';
import { RegexpSchemaEmitter } from './regexpSchemaEmitter.js';

const FIELD = Frame.createNestedCheckingTarget({ value: 'field0', path: '[...path1, "name"]' });

describe('RegexpSchemaEmitter._spellFactoryTypes', () => {
  // N/A: wrong values, because it reads nothing.

  it('types the Input and Output RegExp', () => {
    const regexp = { text: 'RegExp', undefinedness: UNDEFINEDNESS.NEVER };

    expect(RegexpSchemaEmitter._spellFactoryTypes()).toStrictEqual({
      input: regexp,
      output: regexp,
    });
  });
});

describe('RegexpSchemaEmitter._emitBaseCheck', () => {
  // N/A: wrong types, `undefined` and `null` as arguments, because the Schema, target and scope are typed and built by the compiler; every checklist value is walked below as the value the check is handed.

  it('probes the [[OriginalSource]] slot into a fresh local, reporting INVALID_TYPE without it', () => {
    const scope = new Scope();
    scope.nextLocal('time');

    expect(
      RegexpSchemaEmitter._emitBaseCheck({
        schema: readSchema('pvl.regexp()'),
        target: FIELD,
        scope,
      }),
    ).toBe(
      [
        'let probe1: string | undefined;',
        'try {',
        '  probe1 = Reflect.get(RegExp.prototype, "source", field0);',
        '} catch {',
        '  // No [[OriginalSource]] slot.',
        '}',
        'if (probe1 === undefined) {',
        '  issues.push({ code: "INVALID_TYPE", message: "Expected regexp", path: [...path1, "name"] });',
        '}',
      ].join('\n'),
    );
  });

  it('reports the factory’s static message', () => {
    expect(
      RegexpSchemaEmitter._emitBaseCheck({
        schema: readSchema('pvl.regexp({ message: "Čekám výraz" })'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toContain('message: "Čekám výraz"');
  });

  it('runs as the interpreted type check does on every checklist value, a RegExp of another realm and a fake one', () => {
    expectIssuesAsInterpreted({
      statements: [
        RegexpSchemaEmitter._emitBaseCheck({
          schema: readSchema('pvl.regexp()'),
          target: Frame.rootCheckingTarget,
          scope: new Scope(),
        }),
      ],
      interpreted: interpret('pvl.regexp()'),
      inputs: [
        ...SAMPLES.map(([, value]) => value),
        vm.runInNewContext('new RegExp("a")'),
        Object.create(RegExp.prototype),
        RegExp.prototype,
      ],
    });
  });
});

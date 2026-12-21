import { describe, expect, it } from 'vitest';
import { Frame } from '../frame/frame.js';
import { Scope } from '../scope.js';
import { expectIssuesAsInterpreted, interpret } from '../testing/emitted.js';
import { SAMPLES } from '../testing/samples.js';
import { readSchema } from '../testing/schema.js';
import { NeverSchemaEmitter } from './neverSchemaEmitter.js';

const FIELD = Frame.createNestedCheckingTarget({ value: 'field0', path: '[...path1, "name"]' });

describe('NeverSchemaEmitter._emitBaseCheck', () => {
  // N/A: wrong types, `undefined` and `null` as arguments, because the Schema and target are typed and built by the compiler; every checklist value is walked below as the value the check is handed.

  it('fails every value at the target, reporting INVALID_TYPE', () => {
    expect(
      NeverSchemaEmitter._emitBaseCheck({
        schema: readSchema('pvl.never()'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toBe(
      'if (true) {\n  issues.push({ code: "INVALID_TYPE", message: "Expected never", path: [...path1, "name"] });\n}',
    );
  });

  it('reports the factory’s static message', () => {
    expect(
      NeverSchemaEmitter._emitBaseCheck({
        schema: readSchema('pvl.never({ message: "Nic sem nepatří" })'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toContain('message: "Nic sem nepatří"');
  });

  it('runs as the interpreted type check does on every checklist value', () => {
    expectIssuesAsInterpreted({
      statements: [
        NeverSchemaEmitter._emitBaseCheck({
          schema: readSchema('pvl.never()'),
          target: Frame.rootCheckingTarget,
          scope: new Scope(),
        }),
      ],
      interpreted: interpret('pvl.never()'),
      inputs: SAMPLES.map(([, value]) => value),
    });
  });
});

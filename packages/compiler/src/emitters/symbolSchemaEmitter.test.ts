import { describe, expect, it } from 'vitest';
import { Frame } from '../frame/frame.js';
import { Scope } from '../scope.js';
import { expectIssuesAsInterpreted, interpret } from '../testing/emitted.js';
import { SAMPLES } from '../testing/samples.js';
import { readSchema } from '../testing/schema.js';
import { SymbolSchemaEmitter } from './symbolSchemaEmitter.js';

const FIELD = Frame.createNestedCheckingTarget({ value: 'field0', path: '[...path1, "name"]' });

describe('SymbolSchemaEmitter._emitBaseCheck', () => {
  // N/A: wrong types, `undefined` and `null` as arguments, because the Schema and target are typed and built by the compiler; every checklist value is walked below as the value the check is handed.

  it('checks typeof at the target, reporting INVALID_TYPE', () => {
    expect(
      SymbolSchemaEmitter._emitBaseCheck({
        schema: readSchema('pvl.symbol()'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toBe(
      'if (typeof field0 !== "symbol") {\n  issues.push({ code: "INVALID_TYPE", message: "Expected symbol", path: [...path1, "name"] });\n}',
    );
  });

  it('reports the factory’s static message', () => {
    expect(
      SymbolSchemaEmitter._emitBaseCheck({
        schema: readSchema('pvl.symbol({ message: "Čekám symbol" })'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toContain('message: "Čekám symbol"');
  });

  it('runs as the interpreted type check does on every checklist value', () => {
    expectIssuesAsInterpreted({
      statements: [
        SymbolSchemaEmitter._emitBaseCheck({
          schema: readSchema('pvl.symbol()'),
          target: Frame.rootCheckingTarget,
          scope: new Scope(),
        }),
      ],
      interpreted: interpret('pvl.symbol()'),
      inputs: SAMPLES.map(([, value]) => value),
    });
  });
});

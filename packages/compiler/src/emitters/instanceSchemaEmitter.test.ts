import { pvl } from '@pcvl/schema';
import { describe, expect, it } from 'vitest';
import { Frame } from '../frame/frame.js';
import { Scope } from '../scope.js';
import type { InstanceSchema } from '../schemas/instanceSchema.js';
import type { ObjectSchema } from '../schemas/objectSchema.js';
import { UNDEFINEDNESS } from '../spelledType/enums.js';
import { expectIssuesAsInterpreted } from '../testing/emitted.js';
import { SAMPLES } from '../testing/samples.js';
import { readRuntimeArguments, readSchema } from '../testing/schema.js';
import { CHECK_OPTIONS_TYPE_STRING } from './consts/checkOptions.js';
import { InstanceSchemaEmitter, spellInstanceTypeParameterName } from './instanceSchemaEmitter.js';

const FIELD = Frame.createNestedCheckingTarget({ value: 'field0', path: '[...path1, "name"]' });
const DECLARATIONS = 'declare class User {}\ndeclare const max: number;' as const;

class User {
  public readonly name = 'a';
}

class Admin extends User {}

/** The Schema of `expression`, whose class is a declared Runtime Argument. */
const read = (expression: string): InstanceSchema =>
  readSchema(expression, DECLARATIONS) as InstanceSchema;

describe('spellInstanceTypeParameterName', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because a Runtime Argument is read from the AST and indexed by the compiler.

  it('names the type parameter after the class’s Runtime Argument', () => {
    const [first, second] = readRuntimeArguments();

    expect(spellInstanceTypeParameterName(first)).toBe('TArg0Instance');
    expect(spellInstanceTypeParameterName(second)).toBe('TArg1Instance');
  });
});

describe('InstanceSchemaEmitter._spellFactoryParameterTypes', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because the Schema is read from the AST into a typed object.

  it('types the class as an abstract constructor of its type parameter, then its options', () => {
    expect(
      InstanceSchemaEmitter._spellFactoryParameterTypes({ schema: read('pvl.instance(User)') }),
    ).toStrictEqual([
      {
        text: 'abstract new (...args: never) => TArg0Instance',
        typeParameter: 'TArg0Instance = unknown',
      },
      CHECK_OPTIONS_TYPE_STRING,
    ]);
  });
});

describe('InstanceSchemaEmitter._spellFactoryTypes', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because the Schema is read from the AST into a typed object.

  it('types the Input and Output as the class’s type parameter', () => {
    const type = { text: 'TArg0Instance', undefinedness: UNDEFINEDNESS.NEVER };

    expect(
      InstanceSchemaEmitter._spellFactoryTypes({ schema: read('pvl.instance(User)') }),
    ).toStrictEqual({ input: type, output: type });
  });

  it('names the type parameter after the class’s own Runtime Argument, read after another', () => {
    const object = readSchema(
      'pvl.object({ name: pvl.string().max(max), user: pvl.instance(User) })',
      DECLARATIONS,
    ) as ObjectSchema;
    const user = object.shape[1]?.schema as InstanceSchema;

    expect(InstanceSchemaEmitter._spellFactoryTypes({ schema: user }).input.text).toBe(
      'TArg1Instance',
    );
  });
});

describe('InstanceSchemaEmitter._emitBaseCheck', () => {
  // N/A: wrong types, `undefined` and `null` as arguments, because the Schema and target are typed and built by the compiler; every checklist value is walked below as the value the check is handed.

  it('checks instanceof the class off the instance, reporting INVALID_TYPE', () => {
    expect(
      InstanceSchemaEmitter._emitBaseCheck({
        schema: read('pvl.instance(User)'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toBe(
      'if (!(field0 instanceof this.arg0)) {\n  issues.push({ code: "INVALID_TYPE", message: "Expected an instance of the expected class", path: [...path1, "name"] });\n}',
    );
  });

  it('reports the factory’s static message', () => {
    expect(
      InstanceSchemaEmitter._emitBaseCheck({
        schema: read('pvl.instance(User, { message: "Jen uživatel" })'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toContain('message: "Jen uživatel"');
  });

  it('runs as the interpreted check does on every checklist value, a subclass’s instance and a fake one', () => {
    expectIssuesAsInterpreted({
      statements: [
        InstanceSchemaEmitter._emitBaseCheck({
          schema: read('pvl.instance(User)'),
          target: Frame.rootCheckingTarget,
          scope: new Scope(),
        }),
      ],
      interpreted: pvl.instance(User),
      inputs: [
        ...SAMPLES.map(([, value]) => value),
        new User(),
        new Admin(),
        Object.create(User.prototype),
        User,
      ],
      runtimeArguments: [User],
    });
  });
});

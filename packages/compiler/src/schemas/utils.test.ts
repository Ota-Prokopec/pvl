import { describe, expect, it } from 'vitest';
import { DIAGNOSTIC_CODE, SEVERITY } from '../diagnostics/enums.js';
import { EnumSchemaEmitter } from '../emitters/enumSchemaEmitter.js';
import { ObjectSchemaEmitter } from '../emitters/objectSchemaEmitter.js';
import { StringSchemaEmitter } from '../emitters/stringSchemaEmitter.js';
import { readRuntimeArguments } from '../testing/schema.js';
import { createUnsupportedSchemaDiagnostic, findUncompilableCallDiagnostic } from './utils.js';

const FILE = '/repo/src/schemas/user.ts' as const;

describe('createUnsupportedSchemaDiagnostic', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because its arguments are typed and come from a read Schema.

  it('reports UNSUPPORTED_SCHEMA naming the factory and where it is written', () => {
    expect({
      ...createUnsupportedSchemaDiagnostic({ factory: 'union', location: 'line 3', file: FILE }),
    }).toStrictEqual({
      code: DIAGNOSTIC_CODE.UNSUPPORTED_SCHEMA,
      severity: SEVERITY.ERROR,
      message: "The `pvl.union()` on line 3 can't be compiled yet.",
      file: FILE,
    });
  });

  it('names a location in another file, and a non-ASCII file, as given', () => {
    const diagnostic = createUnsupportedSchemaDiagnostic({
      factory: 'union',
      location: 'line 2 of ../složka/😀.ts',
      file: '/repo/src/složka/😀.ts',
    });

    expect(diagnostic.message).toBe(
      "The `pvl.union()` on line 2 of ../složka/😀.ts can't be compiled yet.",
    );
    expect(diagnostic.file).toBe('/repo/src/složka/😀.ts');
  });
});

describe('findUncompilableCallDiagnostic', () => {
  // N/A: wrong types, numbers, special keys and objects, because a call is typed and read by `readSchema`; its arguments are only checked for being spread.

  it.each([
    [StringSchemaEmitter, { name: 'min', args: [3], location: 'line 3' }],
    [StringSchemaEmitter, { name: 'optional', args: [], location: 'line 3' }],
    [StringSchemaEmitter, { name: 'max', args: [-0], location: 'line 3' }],
    [ObjectSchemaEmitter, { name: 'passthrough', args: [], location: 'line 3' }],
  ])('finds nothing for a compiled call with fixed arguments (%#)', (emitter, call) => {
    expect(findUncompilableCallDiagnostic({ emitter, call, file: FILE })).toBeUndefined();
  });

  it('finds nothing for a call whose argument is a Runtime Argument', () => {
    const [refinement] = readRuntimeArguments();

    expect(
      findUncompilableCallDiagnostic({
        emitter: StringSchemaEmitter,
        call: { name: 'refine', args: [refinement], location: 'line 3' },
        file: FILE,
      }),
    ).toBeUndefined();
  });

  it.each([
    [StringSchemaEmitter, 'strict'],
    [EnumSchemaEmitter, 'coerce'],
    [StringSchemaEmitter, '_emitBaseCheck'],
    [StringSchemaEmitter, '__proto__'],
    [StringSchemaEmitter, 'constructor'],
    [StringSchemaEmitter, ''],
  ])('reports UNSUPPORTED_SCHEMA for %o’s `.%s()`, which it doesn’t compile', (emitter, name) => {
    expect({
      ...findUncompilableCallDiagnostic({
        emitter,
        call: { name, args: [], location: 'line 4' },
        file: FILE,
      }),
    }).toStrictEqual({
      code: DIAGNOSTIC_CODE.UNSUPPORTED_SCHEMA,
      severity: SEVERITY.ERROR,
      message: `\`.${name}()\` on line 4 can't be compiled yet.`,
      file: FILE,
    });
  });

  it('reports COMPILE_ARGUMENT_UNRESOLVABLE for a compiled call with a spread argument (`args` `undefined`)', () => {
    expect({
      ...findUncompilableCallDiagnostic({
        emitter: StringSchemaEmitter,
        call: { name: 'min', args: undefined, location: 'line 5' },
        file: FILE,
      }),
    }).toStrictEqual({
      code: DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE,
      severity: SEVERITY.ERROR,
      message:
        'An argument of `.min()` on line 5 is spread, so it has no fixed position for the Compiled Schema to pass it at.',
      file: FILE,
    });
  });

  it('reports UNSUPPORTED_SCHEMA, not the spread, for a spread call its Emitter doesn’t compile', () => {
    expect(
      findUncompilableCallDiagnostic({
        emitter: StringSchemaEmitter,
        call: { name: 'strict', args: undefined, location: 'line 5' },
        file: FILE,
      })?.code,
    ).toBe(DIAGNOSTIC_CODE.UNSUPPORTED_SCHEMA);
  });
});

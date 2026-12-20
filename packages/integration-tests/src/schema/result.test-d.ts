// The schema suite's type half for results: what `validate()` returns, the
// success and failure branches of `Result`, and the `Issue` each failure
// lists, as a user's code reads them.
import { pvl, type FailureResult, type Issue, type IssueCode, type Result } from '@pcvl/schema';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import { describe, expectTypeOf, it } from 'vitest';

describe('validate()', () => {
  it("returns a Result of the Schema's Output", () => {
    expectTypeOf(pvl.string().validate).returns.toEqualTypeOf<Result<string>>();
    expectTypeOf(pvl.string().transform((value) => value.length).validate).returns.toEqualTypeOf<
      Result<number>
    >();
    expectTypeOf(pvl.object({ name: pvl.string() }).validate).returns.toEqualTypeOf<
      Result<{ name: string }>
    >();
  });

  it('takes any input', () => {
    expectTypeOf(pvl.string().validate).parameter(0).toBeUnknown();
  });

  it("returns the same Result from '~standard'.validate, never a Promise", () => {
    const schema = pvl.number();
    expectTypeOf(schema['~standard'].validate).returns.toEqualTypeOf<Result<number>>();
    expectTypeOf(schema['~standard'].vendor).toEqualTypeOf<'@pcvl/schema'>();
    expectTypeOf(schema).toExtend<StandardSchemaV1<number, number>>();
  });
});

describe('Result', () => {
  const result = pvl.string().validate('ab');

  it('is a success or a failure, told apart by issues', () => {
    expectTypeOf<Result<string>>().toEqualTypeOf<
      StandardSchemaV1.SuccessResult<string> | FailureResult
    >();
    if (result.issues) {
      expectTypeOf(result).toEqualTypeOf<FailureResult>();
    } else {
      expectTypeOf(result).toEqualTypeOf<StandardSchemaV1.SuccessResult<string>>();
    }
  });

  it('carries the Output on value, and no issues, on success', () => {
    if (!result.issues) {
      expectTypeOf(result.value).toEqualTypeOf<string>();
      expectTypeOf(result.issues).toEqualTypeOf<undefined>();
    }
  });

  it("lists read-only Issues of this library's Issue type, and no value, on failure", () => {
    expectTypeOf<FailureResult['issues']>().toEqualTypeOf<ReadonlyArray<Issue>>();
    expectTypeOf<FailureResult>().not.toHaveProperty('value');
  });

  it('is a Standard Schema Result, so any Standard Schema tool reads it', () => {
    expectTypeOf<Result<string>>().toExtend<StandardSchemaV1.Result<string>>();
  });
});

describe('Issue', () => {
  it('carries a code, a message and a path that is undefined at the root', () => {
    expectTypeOf<Issue['code']>().toEqualTypeOf<IssueCode>();
    expectTypeOf<Issue['message']>().toEqualTypeOf<string>();
    expectTypeOf<Issue['path']>().toEqualTypeOf<ReadonlyArray<PropertyKey> | undefined>();
  });

  it('codes each failure as one of the Issue codes', () => {
    expectTypeOf<IssueCode>().toEqualTypeOf<
      | 'INVALID_TYPE'
      | 'INVALID_VALUE'
      | 'TOO_SMALL'
      | 'TOO_BIG'
      | 'INVALID_LENGTH'
      | 'NOT_INTEGER'
      | 'UNRECOGNIZED_KEY'
      | 'INVALID_UNION'
      | 'CUSTOM'
    >();
  });

  it('is a Standard Schema Issue', () => {
    expectTypeOf<Issue>().toExtend<StandardSchemaV1.Issue>();
  });
});

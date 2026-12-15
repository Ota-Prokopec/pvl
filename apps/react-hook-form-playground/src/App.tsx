// The playground's sign-up form: `pvlResolver` validates it on every change
// with the Interpreted or the Compiled Schema, and a button benchmarks both.
import { pvlResolver } from '@pcvl/react-hook-form-adapter';
import { useState, type ReactElement } from 'react';
import { useForm, type FieldValues } from 'react-hook-form';
import * as compiledSchemas from '../.pvl/schemas/signup.js';
import { benchmarkResolver, type BenchmarkResult } from './benchmark.js';
import { BENCHMARK_RUNS } from './consts.js';
import * as interpretedSchemas from './schemas/signup.js';

type SchemaKind = 'interpreted' | 'compiled';

type Benchmarks = Record<SchemaKind, BenchmarkResult>;

/** Times `schema`'s resolver on `values`, called as React Hook Form calls a resolver. */
const benchmarkSchema = (
  schema: typeof interpretedSchemas.signup,
  values: FieldValues,
): BenchmarkResult => {
  const resolver = pvlResolver(schema);
  return benchmarkResolver(() =>
    resolver(values as never, undefined, { fields: {}, shouldUseNativeValidation: false }),
  );
};

/** Benchmarks the Interpreted and the Compiled Schema on `values`. */
const runBenchmarks = (values: FieldValues): Benchmarks => ({
  interpreted: benchmarkSchema(interpretedSchemas.signup, values),
  compiled: benchmarkSchema(compiledSchemas.signup, values),
});

/** The form, its live errors and submit payload, and the benchmark. */
export const App = (): ReactElement => {
  const [schemaKind, setSchemaKind] = useState<SchemaKind>('compiled');
  const [submitted, setSubmitted] = useState<unknown>();
  const [benchmarks, setBenchmarks] = useState<Benchmarks>();
  // One declared type, so the form's field types don't become a union.
  const schema: typeof interpretedSchemas.signup =
    schemaKind === 'compiled' ? compiledSchemas.signup : interpretedSchemas.signup;
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm({
    mode: 'onChange',
    resolver: pvlResolver(schema),
  });

  return (
    <main style={{ fontFamily: 'sans-serif', maxWidth: 480, margin: '2rem auto' }}>
      <h1>PVL + React Hook Form</h1>
      <fieldset>
        <legend>Schema</legend>
        {(['interpreted', 'compiled'] as const).map((kind) => (
          <label key={kind} style={{ marginRight: '1rem' }}>
            <input
              type="radio"
              checked={schemaKind === kind}
              onChange={() => setSchemaKind(kind)}
            />
            {kind}
          </label>
        ))}
      </fieldset>
      <form
        onSubmit={handleSubmit(setSubmitted)}
        style={{ display: 'grid', gap: '0.75rem', marginTop: '1rem' }}
      >
        <label>
          Name <input {...register('name')} />
          <p role="alert">{errors.name?.message}</p>
        </label>
        <label>
          Email <input {...register('email')} />
          <p role="alert">{errors.email?.message}</p>
        </label>
        <label>
          Birth date <input type="date" {...register('birthDate')} />
          <p role="alert">{errors.birthDate?.message}</p>
        </label>
        <label>
          Password <input type="password" {...register('password')} />
          <p role="alert">{errors.password?.message}</p>
        </label>
        <label>
          Confirmation <input type="password" {...register('confirmation')} />
          <p role="alert">{errors.root?.message}</p>
        </label>
        <fieldset>
          <legend>Sex</legend>
          <label>
            <input type="radio" value="female" {...register('sex')} /> female
          </label>
          <label>
            <input type="radio" value="male" {...register('sex')} /> male
          </label>
          <p role="alert">{errors.sex?.message}</p>
        </fieldset>
        <button type="submit">Submit</button>
      </form>
      <h2>Benchmark</h2>
      <button type="button" onClick={() => setBenchmarks(runBenchmarks(getValues()))}>
        Run {BENCHMARK_RUNS.toLocaleString()} validations of the current values
      </button>
      {benchmarks && (
        <table>
          <tbody>
            {(['interpreted', 'compiled'] as const).map((kind) => (
              <tr key={kind}>
                <td>{kind}</td>
                <td>{benchmarks[kind].totalMilliseconds.toFixed(1)} ms</td>
                <td>{Math.round(benchmarks[kind].operationsPerSecond).toLocaleString()} ops/s</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <h2>formState.errors</h2>
      <pre>{JSON.stringify(errors, (key, value) => (key === 'ref' ? undefined : value), 2)}</pre>
      <h2>Last valid submit</h2>
      <pre>{JSON.stringify(submitted, null, 2)}</pre>
    </main>
  );
};

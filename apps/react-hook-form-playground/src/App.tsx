// The playground's sign-up form: `pvlResolver` validates it on every change
// with the Interpreted or the Compiled Schema, and a button benchmarks both.
import { pvlResolver } from '@pcvl/react-hook-form-adapter';
import { useState, type ReactElement } from 'react';
import { useForm } from 'react-hook-form';
import { benchmarkSchema } from './benchmark.js';
import { BENCHMARK_RUNS, SIGNUP_SCHEMA_BY_SCHEMA_KIND } from './consts.js';
import { SCHEMA_KIND, type SchemaKind } from './enums.js';
import type { BenchmarkResult, SignupSchema, SignupValues } from './types.js';

const SCHEMA_KINDS = Object.values(SCHEMA_KIND);

type Benchmarks = Record<SchemaKind, BenchmarkResult>;

/**
 * Benchmarks every Schema kind on `values`.
 *
 * ```ts
 * runBenchmarks(values); // { INTERPRETED: { totalMilliseconds: 90, ... }, COMPILED: { ... } }
 * ```
 */
const runBenchmarks = (values: SignupValues): Benchmarks => ({
  INTERPRETED: benchmarkSchema({ schema: SIGNUP_SCHEMA_BY_SCHEMA_KIND.INTERPRETED, values }),
  COMPILED: benchmarkSchema({ schema: SIGNUP_SCHEMA_BY_SCHEMA_KIND.COMPILED, values }),
});

/**
 * The sign-up form with its live errors and submit payload, and the benchmark.
 *
 * ```tsx
 * createRoot(rootElement).render(<App />);
 * ```
 */
export const App = (): ReactElement => {
  const [schemaKind, setSchemaKind] = useState<SchemaKind>(SCHEMA_KIND.COMPILED);
  const [submitted, setSubmitted] = useState<unknown>();
  const [benchmarks, setBenchmarks] = useState<Benchmarks>();
  const schema: SignupSchema = SIGNUP_SCHEMA_BY_SCHEMA_KIND[schemaKind];
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm({ mode: 'onChange', resolver: pvlResolver(schema) });

  return (
    <main style={{ fontFamily: 'sans-serif', maxWidth: 480, margin: '2rem auto' }}>
      <h1>PVL + React Hook Form</h1>
      <fieldset>
        <legend>Schema</legend>
        {SCHEMA_KINDS.map((kind) => (
          <label key={kind} style={{ marginRight: '1rem' }}>
            <input
              type="radio"
              name="schemaKind"
              checked={schemaKind === kind}
              onChange={() => setSchemaKind(kind)}
            />
            {kind.toLowerCase()}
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
          {/* The password/confirmation check is on the whole object, so it lands on `errors.root`. */}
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
            {SCHEMA_KINDS.map((kind) => (
              <tr key={kind}>
                <td>{kind.toLowerCase()}</td>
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

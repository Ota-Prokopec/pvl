import type { InferInput } from '@pcvl/schema';
import type { signup } from './schemas/signup.js';

/** The sign-up Schema; the Compiled Schema has the same type, so the form's field types don't become a union. */
export type SignupSchema = typeof signup;

export type SignupValues = InferInput<SignupSchema>;

export type BenchmarkResult = { totalMilliseconds: number; operationsPerSecond: number };

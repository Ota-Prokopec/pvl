// A Runtime Argument: a method's argument the compiler can't read
// statically, which a Compiled Schema evaluates once, where it is written,
// rather than reading it at compile time (ADR-0030).
import type { Node } from 'ts-morph';
import { CHECK_OPTIONS_TYPE_STRING } from '../emitters/consts/checkOptions.js';
import { js } from '../emitters/utils/js.js';
import type { Schema } from '../schemas/schema.js';
import type { SpelledParameterType } from '../spelledType/types.js';
import type { ChainedRuntimeArgument, RuntimeArgumentParameter } from './types.js';

/** What {@link RuntimeArgument.getArgumentParameters} reads a Compiled Schema's Runtime Arguments for: its Schema, and, at the root, the hoisted `const`s holding them; `undefined` for a nested class, which is passed its parent's fields. */
type GetArgumentParametersArgs = {
  schema: Schema;
  hoistedNameByExpression: ReadonlyMap<Node, string> | undefined;
};

/**
 * A method's argument that isn't a literal written in place, such as a
 * `const`, a parameter, a call or an import: `max` in
 * `(max: number) => pvl.compile(pvl.string().max(max))`. Its Compiled
 * Schema's constructor takes its value, which the expression as written
 * evaluates to, and its emitted checks read it off the instance.
 * Each one a `pvl.compile(...)` call reaches is numbered in the order it is
 * read, which is the order it is written in.
 *
 * ```ts
 * new RuntimeArgument(<max>, 0).fieldName     // 'arg0'
 * new RuntimeArgument(<max>, 0).emitReading() // 'this.arg0'
 * ```
 */
export class RuntimeArgument {
  /** The argument as written, which the Compiled Schema evaluates. */
  public readonly expression: Node;
  /** Its place among the Runtime Arguments its `pvl.compile(...)` call reaches, from 0. */
  public readonly index: number;

  /** The Runtime Argument `expression` is, the `index`th one its `pvl.compile(...)` call reaches. */
  public constructor(expression: Node, index: number) {
    this.expression = expression;
    this.index = index;
  }

  /**
   * An argument that is always a Runtime Argument, such as `.refine()`'s or
   * `.transform()`'s function, as it is never a literal, returned as one;
   * anything else is a bug in the compiler, never a user error, which throws.
   *
   * ```ts
   * RuntimeArgument.assert(<the 1st Runtime Argument>) // <the 1st Runtime Argument>
   * RuntimeArgument.assert((value) => value > 0)      // throws: a function is never read as a literal
   * RuntimeArgument.assert(undefined)                 // throws: a spread argument has no position
   * ```
   */
  public static assert(argument: unknown): RuntimeArgument {
    if (!(argument instanceof RuntimeArgument)) {
      throw new Error(
        `Expected a Runtime Argument, not ${String(argument)}: a bug in the compiler.`,
      );
    }
    return argument;
  }

  /** The Compiled Schema's field holding its value: `arg0`, `arg1`, … */
  public get fieldName(): string {
    return `arg${String(this.index)}`;
  }

  /**
   * How the Compiled Schema's checks read its value: its field, off the
   * instance.
   *
   * ```ts
   * <the 1st Runtime Argument>.emitReading() // 'this.arg0'
   * ```
   */
  public emitReading(): string {
    return `this.${this.fieldName}`;
  }

  /**
   * The type parameter a Compiled Schema is generic in for what it returns,
   * when it is a function whose return type decides the Schema's `Output`,
   * as `.transform()`'s does: `TArg0Output`, …
   */
  public get outputTypeParameterName(): string {
    return `TArg${String(this.index)}Output`;
  }

  /**
   * The type parameter a Compiled Schema is generic in for the type its
   * `.refine()` predicate narrows the Output to, when it is a type
   * predicate (ADR-0051): `TArg0Refined`, …
   */
  public get refinedTypeParameterName(): string {
    return `TArg${String(this.index)}Refined`;
  }

  /**
   * Every Runtime Argument of the methods chained onto `schema` and onto
   * every Schema nested in it, in the order they are numbered, as its
   * Compiled Schema's constructor takes them: the type of the parameter, from
   * its own Schema's emitter (`parameterTypes`); what is passed for it, the
   * argument as written or its hoisted `const` at the root, its parent's
   * field in a nested class; and, at the root, the
   * type parameter its type names, which its emitter spells with it, for a
   * `.transform()`'s function or a `.refine()`'s predicate. Throws for a
   * parameter with no type, which is a bug in an emitter, never a user
   * error.
   *
   * ```ts
   * RuntimeArgument.getArgumentParameters({ schema: <pvl.string().max(max)>, hoistedNameByExpression: new Map() })
   * // [{ fieldName: 'arg0', type: 'number', passedExpression: 'max', typeParameter: undefined }]
   * RuntimeArgument.getArgumentParameters({ schema: <pvl.string().transform(trim)>, hoistedNameByExpression: new Map() })
   * // [{ fieldName: 'arg0', type: '(value: string) => TArg0Output', passedExpression: 'trim', typeParameter: 'TArg0Output = unknown' }]
   * RuntimeArgument.getArgumentParameters({ schema: <pvl.string().refine(isAhoj)>, hoistedNameByExpression: new Map() })
   * // [{ fieldName: 'arg0', type: '((value: string) => value is TArg0Refined) | ((value: string) => boolean)', passedExpression: 'isAhoj', typeParameter: 'TArg0Refined extends string = string' }]
   * RuntimeArgument.getArgumentParameters({ schema: <pvl.string().transform(trim)>, hoistedNameByExpression: undefined })
   * // [{ fieldName: 'arg0', type: '(value: string) => TArg0Output', passedExpression: 'this.arg0', typeParameter: undefined }]
   * ```
   */
  /**
   * The type of the parameter a Compiled Schema's constructor takes
   * `chainedArgument` as: its factory's `{ message }` is Check Options
   * (ADR-0059); a method's is spelled by its owner's emitter
   * (`parameterTypes`), as another factory argument is
   * (`_spellFactoryParameterTypes`). Throws for an argument with no type,
   * which is a bug in an emitter, never a user error.
   *
   * ```ts
   * RuntimeArgument.spellParameterType({ argument: <options>, owner: <pvl.string(options)> })                         // '{ message?: string } | undefined'
   * RuntimeArgument.spellParameterType({ argument: <max>, owner: <pvl.string().max(max)>, call: <.max(max)>, position: 0 }) // 'number'
   * RuntimeArgument.spellParameterType({ argument: <User>, owner: <pvl.instance(User)>, call: undefined, position: 0 })    // { text: 'abstract new (...args: never) => TArg0Instance', typeParameter: 'TArg0Instance = unknown' }
   * ```
   */
  private static spellParameterType(chainedArgument: ChainedRuntimeArgument): SpelledParameterType {
    if (!('call' in chainedArgument)) {
      return CHECK_OPTIONS_TYPE_STRING;
    }
    const { owner, call, position } = chainedArgument;
    const { emitter } = owner;
    const type = (
      call === undefined
        ? emitter._spellFactoryParameterTypes?.({ schema: owner })
        : emitter._spellParameterTypes({ schema: owner, call })
    )?.[position];
    if (type === undefined) {
      throw new Error(
        `${emitter.name} has no type for argument ${String(position)} of ${call === undefined ? `pvl.${owner.factory}` : `.${call.name}`}().`,
      );
    }
    return type;
  }

  public static getArgumentParameters({
    schema,
    hoistedNameByExpression,
  }: GetArgumentParametersArgs): RuntimeArgumentParameter[] {
    const isRoot = hoistedNameByExpression !== undefined; // because `hoistedNameByExpression` is a composite variable only for composite schemas (for root schemas)
    return [...schema.findChainedRuntimeArguments()]
      .sort((left, right) => left.argument.index - right.argument.index)
      .map((chainedArgument) => {
        const { argument } = chainedArgument;
        const type = RuntimeArgument.spellParameterType(chainedArgument);
        return {
          fieldName: argument.fieldName,
          type: typeof type === 'string' ? type : type.text,
          passedExpression:
            hoistedNameByExpression === undefined
              ? js`this.${argument.fieldName}`
              : (hoistedNameByExpression.get(argument.expression) ?? argument.expression.getText()),
          // Only the root's class is generic: a nested one is written inside it.
          typeParameter: isRoot && typeof type !== 'string' ? type.typeParameter : undefined,
        };
      });
  }
}

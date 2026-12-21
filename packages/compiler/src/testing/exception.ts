// What a `read…`/`follow…` AST helper throws, as plain data, for the unit
// tests asserting which exception it throws and at which node.
import { BaseException } from '../exceptions/baseException.js';

/** A BaseException as plain data: its class's name and the text of the node it is thrown at. */
export type ThrownException = { name: string; at: string };

/**
 * The BaseException `run` throws, as its name and the text of its
 * `offendingNode`. Rethrows anything else, and throws when `run` returns.
 *
 * ```ts
 * thrownException(() => GenericAst.readStaticValue(<f()>)) // { name: 'UnresolvedNodeException', at: 'f()' }
 * ```
 */
export const thrownException = (run: () => unknown): ThrownException => {
  try {
    run();
  } catch (error) {
    if (error instanceof BaseException) {
      return { name: error.name, at: error.offendingNode.getText() };
    }
    throw error;
  }
  throw new Error('Nothing was thrown.');
};

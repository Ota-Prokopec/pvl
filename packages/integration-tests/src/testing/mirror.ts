// Reads what `pvl compile` emitted for one case module of the corpus, for the
// compiling suite: each compiled case's Schema, and every other top-level
// statement of the mirror that its source module doesn't hold verbatim.
import * as fs from 'node:fs';
import ts from 'typescript';

const PACKAGE_ROOT = new URL('../../', import.meta.url);

/** The emitted text of one mirrored case module. */
export type EmittedModule = {
  /** The generated header line, then each statement the compiler added or rewrote. */
  readonly rewritten: string;
  /** Each case whose `schema` the compiler rewrote, by name, to that `schema`'s text. */
  readonly schemas: Readonly<Record<string, string>>;
};

/** A case's `schema` initializer: `export const name = { schema: ..., ... } satisfies Case;`. */
const findCaseSchema = (statement: ts.Statement): [string, ts.Expression] | undefined => {
  if (!ts.isVariableStatement(statement)) return undefined;
  const [declaration] = statement.declarationList.declarations;
  const initializer = declaration?.initializer;
  if (initializer === undefined || !ts.isSatisfiesExpression(initializer)) return undefined;
  if (!ts.isObjectLiteralExpression(initializer.expression)) return undefined;
  const schema = initializer.expression.properties.find(
    (property): property is ts.PropertyAssignment =>
      ts.isPropertyAssignment(property) && property.name.getText() === 'schema',
  );
  return schema && [declaration!.name.getText(), schema.initializer];
};

/** Reads the emitted text of `.pvl/corpus/<moduleName>.ts` against `src/corpus/<moduleName>.ts`. */
export const readEmittedModule = (moduleName: string): EmittedModule => {
  const source = fs.readFileSync(new URL(`src/corpus/${moduleName}.ts`, PACKAGE_ROOT), 'utf8');
  const mirror = fs.readFileSync(new URL(`.pvl/corpus/${moduleName}.ts`, PACKAGE_ROOT), 'utf8');
  const file = ts.createSourceFile(`${moduleName}.ts`, mirror, ts.ScriptTarget.Latest, true);
  const rewritten = [mirror.slice(0, mirror.indexOf('\n'))];
  const schemas: Record<string, string> = {};

  for (const statement of file.statements) {
    const text = statement.getText();
    if (source.includes(text)) continue;
    const caseSchema = findCaseSchema(statement);
    if (caseSchema === undefined) rewritten.push(text);
    else schemas[caseSchema[0]] = caseSchema[1].getText();
  }
  return { rewritten: rewritten.join('\n\n'), schemas };
};

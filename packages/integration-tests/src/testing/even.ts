// A class whose `Symbol.hasInstance` claims every even number, for the
// `pvl.instance()` cases. It sits outside the scanned `src/corpus/`, so a case
// module and its `pvl compile` mirror import the same class.
export class Even {
  static [Symbol.hasInstance](value: unknown): boolean {
    return typeof value === 'number' && value % 2 === 0;
  }
}

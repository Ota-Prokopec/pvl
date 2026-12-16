// An abstract class for the `pvl.instance()` cases. It sits outside the
// scanned `src/corpus/`, so a case module and its `pvl compile` mirror import
// the same class, as `instanceof` needs.
export abstract class Shape {
  abstract area(): number;
}

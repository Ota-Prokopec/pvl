# Set and Map Issue paths address an entry by its iteration index

**A failure inside a `pvl.set()` item is reported at `[...path, i]`, and one inside a `pvl.map()` entry at `[...path, i, 'key']` or `[...path, i, 'value']`, where `i` is the entry's 0-based position in the collection's iteration order. The entry itself, or a Map key, is never a path segment. `Issue.path` stays `ReadonlyArray<PropertyKey>`.**

```ts
pvl.object({ tags: pvl.set(pvl.string()) }).validate({ tags: new Set(['a', 42]) });
// { issues: [{ code: 'INVALID_TYPE', message: 'Expected string', path: ['tags', 1] }] }

pvl.map(pvl.string(), pvl.number()).validate(
  new Map([
    ['a', 1],
    [{}, 'x'],
  ]),
);
// { issues: [{ path: [1, 'key'], … }, { path: [1, 'value'], … }] }
```

## Why

A Set item and a Map key can be any value: an object, a symbol, `NaN`. `Issue.path` is `PropertyKey[]` in Standard Schema, and every consumer (form libraries, error formatters) reads it that way, so a value that isn't a string, number or symbol can't be a segment. Even when it could, an object segment would print as `[object Object]` and two equal-looking keys couldn't be told apart.

The iteration index is always a number, the same one an array's path uses, and it names one entry exactly: `[...set][i]` and `[...map][i]` get it back. Insertion order is the iteration order of both, so it is stable for a given value. A Map entry has two Schemas, so its index is followed by `'key'` or `'value'`, which tells a key failure from a value failure at the same entry.

## Consequences

- A path into a Set or Map is read against the collection's iteration order, not its contents: `['tags', 1]` is the second item iterated, whatever it is.
- The compiled side builds the same path from the same loop index, so the differential test compares them as it does an array's.
- Mutating the collection between validating and reading the path can point the path at another entry, as with an array.

## Considered options

- **The item or key itself as the segment.** Rejected: it breaks `PropertyKey[]`, and an object segment is unreadable.
- **A Map key as the segment when it is a `PropertyKey`, the index otherwise.** Rejected: one Schema would report two path shapes, chosen by the data, and a string key `'1'` would read like an index.
- **Widening `Issue.path` to `unknown[]`.** Rejected: it breaks Standard Schema conformance ([ADR-0001](./0001-adopt-standard-schema.md)).

import { describe, expect, it } from 'vitest';
import { Destination } from './destination.js';

/** A Destination's fields as a plain object, so `toStrictEqual` compares them alone. */
const plain = ({ absolutePath, relativePath, isDefault }: Destination): object => ({
  absolutePath,
  relativePath,
  isDefault,
});

describe('Destination.resolveDestination', () => {
  it('falls back on the default `.pvl` directory when destination is unset', () => {
    expect(
      plain(Destination.resolveDestination('/repo', { destination: undefined })),
    ).toStrictEqual({
      absolutePath: '/repo/.pvl',
      relativePath: { absoluteBase: '/repo', pathFromBase: '.pvl' },
      isDefault: true,
    });
  });

  it('resolves and normalizes a relative destination against the base directory', () => {
    expect(
      plain(Destination.resolveDestination('/repo', { destination: './out/../generated' })),
    ).toStrictEqual({
      absolutePath: '/repo/generated',
      relativePath: { absoluteBase: '/repo', pathFromBase: 'generated' },
      isDefault: false,
    });
  });

  it('keeps an absolute destination, placed against the base directory', () => {
    expect(
      plain(Destination.resolveDestination('/repo', { destination: '/elsewhere/out' })),
    ).toStrictEqual({
      absolutePath: '/elsewhere/out',
      relativePath: { absoluteBase: '/repo', pathFromBase: '../elsewhere/out' },
      isDefault: false,
    });
  });

  it('reads `.pvl` written out as set, not as the default', () => {
    expect(Destination.resolveDestination('/repo', { destination: '.pvl' }).isDefault).toBe(false);
  });

  it('resolves an empty destination to the base directory itself', () => {
    // The config's schema rejects an empty destination before it gets here.
    expect(plain(Destination.resolveDestination('/repo', { destination: '' }))).toStrictEqual({
      absolutePath: '/repo',
      relativePath: { absoluteBase: '/repo', pathFromBase: '' },
      isDefault: false,
    });
  });

  it('keeps `__proto__`, `constructor` and numeric names', () => {
    expect(
      Destination.resolveDestination('/repo', { destination: '__proto__/constructor/0' })
        .relativePath.pathFromBase,
    ).toBe('__proto__/constructor/0');
  });

  it('keeps non-ASCII and very long names', () => {
    const long = 'a'.repeat(10_000);
    expect(
      Destination.resolveDestination('/repo', { destination: `výstup/📁/שלום/${long}` })
        .absolutePath,
    ).toBe(`/repo/výstup/📁/שלום/${long}`);
  });

  it('reads the destination off a frozen config', () => {
    expect(
      Destination.resolveDestination('/repo', Object.freeze({ destination: 'out' })).absolutePath,
    ).toBe('/repo/out');
  });

  // N/A: wrong types and `null`, because `PvlConfig` was validated by the config's schema before it gets here.
  // N/A: numbers, collections, cyclic and class-instance values, because only the `destination` string is read.
});

describe('Destination.getTemporaryDestination', () => {
  it('is the `.pvl-tmp` sibling, against the same base, as default as its destination', () => {
    const destination = Destination.resolveDestination('/repo', { destination: undefined });
    expect(plain(destination.getTemporaryDestination())).toStrictEqual({
      absolutePath: '/repo/.pvl.pvl-tmp',
      relativePath: { absoluteBase: '/repo', pathFromBase: '.pvl.pvl-tmp' },
      isDefault: true,
    });
  });

  it('keeps a set destination set, nested and outside the base alike', () => {
    expect(
      plain(
        Destination.resolveDestination('/repo', {
          destination: '../out',
        }).getTemporaryDestination(),
      ),
    ).toStrictEqual({
      absolutePath: '/out.pvl-tmp',
      relativePath: { absoluteBase: '/repo', pathFromBase: '../out.pvl-tmp' },
      isDefault: false,
    });
  });

  // N/A: the wrong-values checklist, because it takes no argument; its destination's own values are walked by `resolveDestination`'s cases.
});

describe('Destination.getOldDestination', () => {
  it('is the `.pvl-old` sibling, against the same base, as default as its destination', () => {
    const destination = Destination.resolveDestination('/repo', { destination: undefined });
    expect(plain(destination.getOldDestination())).toStrictEqual({
      absolutePath: '/repo/.pvl.pvl-old',
      relativePath: { absoluteBase: '/repo', pathFromBase: '.pvl.pvl-old' },
      isDefault: true,
    });
  });

  it('keeps a set destination set', () => {
    expect(
      plain(Destination.resolveDestination('/repo', { destination: 'gen' }).getOldDestination()),
    ).toStrictEqual({
      absolutePath: '/repo/gen.pvl-old',
      relativePath: { absoluteBase: '/repo', pathFromBase: 'gen.pvl-old' },
      isDefault: false,
    });
  });

  // N/A: the wrong-values checklist, because it takes no argument; its destination's own values are walked by `resolveDestination`'s cases.
});

describe('Destination.toSiblingDestination', () => {
  const destination = Destination.resolveDestination('/repo', { destination: 'gen' });

  it('appends the suffix to the name, in the same parent and against the same base', () => {
    expect(plain(destination['toSiblingDestination']('.bak'))).toStrictEqual({
      absolutePath: '/repo/gen.bak',
      relativePath: { absoluteBase: '/repo', pathFromBase: 'gen.bak' },
      isDefault: false,
    });
  });

  it('gives an equal Destination for an empty suffix', () => {
    expect(plain(destination['toSiblingDestination'](''))).toStrictEqual(plain(destination));
  });

  it('appends a non-ASCII or very long suffix as written', () => {
    const suffix = `.zálohа-📁-${'a'.repeat(10_000)}`;
    expect(destination['toSiblingDestination'](suffix).absolutePath).toBe(`/repo/gen${suffix}`);
  });

  it('reads a suffix holding a separator as a path into the destination', () => {
    expect(destination['toSiblingDestination']('/inner').relativePath.pathFromBase).toBe(
      'gen/inner',
    );
  });

  it('appends `__proto__`, `constructor` and numeric suffixes as written', () => {
    expect(destination['toSiblingDestination']('__proto__').absolutePath).toBe(
      '/repo/gen__proto__',
    );
    expect(destination['toSiblingDestination']('constructor').absolutePath).toBe(
      '/repo/genconstructor',
    );
    expect(destination['toSiblingDestination']('0').absolutePath).toBe('/repo/gen0');
  });

  // N/A: wrong types, `undefined` and `null`, because `suffix` is typed `string` and is always one of the two suffix constants.
  // N/A: numbers, collections, cyclic, frozen and class-instance values, because it takes a string.
});

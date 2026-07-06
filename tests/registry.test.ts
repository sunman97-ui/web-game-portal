import { describe, expect, it } from 'vitest';
import { buildRegistry, validateManifest } from '../src/platform/registry';

describe('registry discovery', () => {
  it('reports no problems for the games in src/games/', () => {
    const { problems } = buildRegistry();
    expect(problems).toEqual([]);
  });

  it('has unique ids', () => {
    const { entries } = buildRegistry();
    const ids = entries.map((e) => e.manifest.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('excludes underscore-prefixed folders (e.g. _template)', () => {
    const { entries } = buildRegistry();
    expect(entries.some((e) => e.manifest.id.startsWith('_'))).toBe(false);
  });
});

describe('validateManifest', () => {
  const valid = {
    id: 'demo',
    title: 'Demo',
    description: 'A demo game.',
    tags: ['arcade'],
    controls: 'Arrows to steer',
    aspectRatio: 4 / 3,
    version: '1.0.0',
  };

  it('accepts a valid manifest', () => {
    expect(validateManifest(valid, 'demo')).toEqual([]);
  });

  it('rejects id/folder mismatch', () => {
    expect(validateManifest(valid, 'other-folder')).not.toEqual([]);
  });

  it('rejects non-kebab-case ids', () => {
    for (const id of ['Demo', 'demo game', 'demo_game', '-demo', 'demo-', '']) {
      expect(validateManifest({ ...valid, id }, id)).not.toEqual([]);
    }
  });

  it('rejects missing fields', () => {
    expect(validateManifest({ id: 'demo' }, 'demo').length).toBeGreaterThan(0);
  });

  it('rejects a non-object manifest', () => {
    expect(validateManifest(undefined, 'demo')).not.toEqual([]);
  });

  it('rejects bad aspect ratios', () => {
    for (const aspectRatio of [0, -1, NaN, Infinity, '4/3']) {
      expect(validateManifest({ ...valid, aspectRatio }, 'demo')).not.toEqual([]);
    }
  });

  it('rejects non-string tags', () => {
    expect(validateManifest({ ...valid, tags: ['ok', 3] }, 'demo')).not.toEqual([]);
  });
});

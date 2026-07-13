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

// Raw source text of every game file, keyed by glob path — same import.meta.glob mechanism
// registry.ts itself uses for discovery, just with `query: '?raw'` so files are read as text
// instead of executed as modules (no Node fs/path — those aren't typed in this project, and
// import.meta.glob is already the established, already-typed way to enumerate src/games/*).
const gameFileSources = import.meta.glob<string>(['../src/games/*/**/*.ts', '!**/_*/**'], {
  eager: true,
  query: '?raw',
  import: 'default',
});

function gameFolderOf(globPath: string): string {
  return globPath.match(/\/games\/([^/]+)\//)?.[1] ?? '';
}

describe('cross-game import boundary', () => {
  // PLAN.md §2.1 claims games never import from each other, but no ESLint zone can express a
  // many-to-many "not self" rule (eslint-plugin-import's no-restricted-paths needs one zone per
  // game pair) — this is the registry-test backstop named in docs/striker-visuals-plan.md's M5
  // punch list. Static source scan; no bundler/type info needed beyond the raw file text.
  it('no game imports from another game folder', () => {
    const files = Object.entries(gameFileSources).map(([path, content]) => ({
      path,
      game: gameFolderOf(path),
      content,
    }));
    const games = [...new Set(files.map((f) => f.game))];
    const violations: string[] = [];

    for (const file of files) {
      const specifiers = [...file.content.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
      for (const spec of specifiers) {
        for (const otherGame of games) {
          if (otherGame === file.game) continue;
          if (new RegExp(`(^|/)${otherGame}(/|$)`).test(spec)) {
            violations.push(`${file.path}: imports "${spec}" (crosses into games/${otherGame})`);
          }
        }
      }
    }

    expect(violations).toEqual([]);
  });
});

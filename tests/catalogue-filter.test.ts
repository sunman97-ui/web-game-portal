import { describe, expect, it } from 'vitest';

import type { GameManifest } from '../src/platform/game-api';
import { collectTags, filterManifests } from '../src/shell/filter';

function manifest(overrides: Partial<GameManifest> & { id: string }): GameManifest {
  return {
    title: overrides.id,
    description: '',
    tags: [],
    controls: '',
    aspectRatio: 4 / 3,
    version: '0.1.0',
    ...overrides,
  };
}

const games = [
  manifest({ id: 'snake', title: 'Snake', description: 'Eat, grow.', tags: ['arcade', 'classic'] }),
  manifest({ id: 'breakout', title: 'Breakout', description: 'Smash every brick.', tags: ['arcade', 'classic'] }),
  manifest({ id: 'minesweeper', title: 'Minesweeper', description: 'Clear the board.', tags: ['puzzle', 'classic'] }),
];

const none = new Set<string>();

describe('catalogue filter', () => {
  it('empty query and no tags returns everything', () => {
    expect(filterManifests(games, '', none)).toHaveLength(3);
  });

  it('matches title case-insensitively', () => {
    const out = filterManifests(games, 'SNAKE', none);
    expect(out.map((m) => m.id)).toEqual(['snake']);
  });

  it('matches description text', () => {
    const out = filterManifests(games, 'brick', none);
    expect(out.map((m) => m.id)).toEqual(['breakout']);
  });

  it('ignores surrounding whitespace', () => {
    expect(filterManifests(games, '  mine  ', none)).toHaveLength(1);
  });

  it('single tag filters', () => {
    const out = filterManifests(games, '', new Set(['puzzle']));
    expect(out.map((m) => m.id)).toEqual(['minesweeper']);
  });

  it('multiple tags AND together', () => {
    const out = filterManifests(games, '', new Set(['arcade', 'classic']));
    expect(out.map((m) => m.id)).toEqual(['snake', 'breakout']);
  });

  it('query and tags combine', () => {
    const out = filterManifests(games, 'smash', new Set(['arcade']));
    expect(out.map((m) => m.id)).toEqual(['breakout']);
    expect(filterManifests(games, 'smash', new Set(['puzzle']))).toHaveLength(0);
  });

  it('no matches returns empty, never throws', () => {
    expect(filterManifests(games, 'zzz', none)).toEqual([]);
    expect(filterManifests([], 'anything', new Set(['arcade']))).toEqual([]);
  });

  it('collectTags dedupes and sorts', () => {
    expect(collectTags(games)).toEqual(['arcade', 'classic', 'puzzle']);
  });
});

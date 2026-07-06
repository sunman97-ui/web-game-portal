import { beforeEach, describe, expect, it } from 'vitest';
import { createGameStorage, createShellStorage } from '../src/platform/storage';

beforeEach(() => {
  localStorage.clear();
});

describe('ScopedStorage', () => {
  it('round-trips values', () => {
    const storage = createGameStorage('snake');
    storage.set('best', 42);
    expect(storage.get<number>('best')).toBe(42);
    storage.set('settings', { speed: 'fast' });
    expect(storage.get<{ speed: string }>('settings')).toEqual({ speed: 'fast' });
  });

  it('returns undefined for absent keys', () => {
    expect(createGameStorage('snake').get('missing')).toBeUndefined();
  });

  it('namespaces keys per game', () => {
    const snake = createGameStorage('snake');
    const breakout = createGameStorage('breakout');
    snake.set('best', 10);
    expect(breakout.get('best')).toBeUndefined();
    expect(localStorage.getItem('gp:snake:best')).not.toBeNull();
  });

  it('keeps shell storage separate from game storage', () => {
    createShellStorage().set('muted', true);
    expect(localStorage.getItem('gp:shell:muted')).not.toBeNull();
    expect(createGameStorage('shell-fake').get('muted')).toBeUndefined();
  });

  it('writes a versioned envelope', () => {
    createGameStorage('snake').set('best', 7);
    expect(JSON.parse(localStorage.getItem('gp:snake:best')!)).toEqual({ v: 1, data: 7 });
  });

  it('discards values with a mismatched version', () => {
    localStorage.setItem('gp:snake:best', JSON.stringify({ v: 0, data: 99 }));
    expect(createGameStorage('snake').get('best')).toBeUndefined();
    expect(localStorage.getItem('gp:snake:best')).toBeNull(); // discarded, not kept
  });

  it('discards corrupted values without throwing', () => {
    localStorage.setItem('gp:snake:best', 'not-json{');
    expect(createGameStorage('snake').get('best')).toBeUndefined();
    expect(localStorage.getItem('gp:snake:best')).toBeNull();
  });

  it('discards non-envelope values', () => {
    localStorage.setItem('gp:snake:best', JSON.stringify(123));
    expect(createGameStorage('snake').get('best')).toBeUndefined();
  });

  it('removes values', () => {
    const storage = createGameStorage('snake');
    storage.set('best', 1);
    storage.remove('best');
    expect(storage.get('best')).toBeUndefined();
  });
});

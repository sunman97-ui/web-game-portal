import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { navigate, parseHash, routeToHash, startRouter } from '../src/shell/router';

describe('parseHash', () => {
  it('parses the catalogue route from an empty or root hash', () => {
    expect(parseHash('')).toEqual({ name: 'catalogue' });
    expect(parseHash('#/')).toEqual({ name: 'catalogue' });
  });

  it('parses a play route', () => {
    expect(parseHash('#/play/snake')).toEqual({ name: 'play', gameId: 'snake' });
  });

  it('parses a multi-word kebab-case id', () => {
    expect(parseHash('#/play/my-cool-game')).toEqual({ name: 'play', gameId: 'my-cool-game' });
  });

  it('falls back to catalogue for unrecognized hashes', () => {
    expect(parseHash('#/unknown')).toEqual({ name: 'catalogue' });
    expect(parseHash('#/play/')).toEqual({ name: 'catalogue' });
    expect(parseHash('#/play/Bad_ID')).toEqual({ name: 'catalogue' });
    expect(parseHash('random garbage')).toEqual({ name: 'catalogue' });
  });
});

describe('routeToHash', () => {
  it('renders the catalogue route as #/', () => {
    expect(routeToHash({ name: 'catalogue' })).toBe('#/');
  });

  it('renders a play route as #/play/<id>', () => {
    expect(routeToHash({ name: 'play', gameId: 'breakout' })).toBe('#/play/breakout');
  });

  it('round-trips through parseHash', () => {
    const hash = '#/play/minesweeper';
    expect(routeToHash(parseHash(hash))).toBe(hash);
  });
});

describe('navigate', () => {
  beforeEach(() => {
    window.location.hash = '';
  });

  afterEach(() => {
    window.location.hash = '';
  });

  it('sets window.location.hash to the route hash', () => {
    navigate({ name: 'play', gameId: 'fishing' });
    expect(window.location.hash).toBe('#/play/fishing');
    navigate({ name: 'catalogue' });
    expect(window.location.hash).toBe('#/');
  });
});

describe('startRouter', () => {
  let stop: (() => void) | undefined;

  beforeEach(() => {
    window.location.hash = '';
  });

  afterEach(() => {
    stop?.();
    stop = undefined;
    window.location.hash = '';
  });

  it('fires immediately with the current route', () => {
    window.location.hash = '#/play/snake';
    const onRoute = vi.fn();
    stop = startRouter(onRoute);
    expect(onRoute).toHaveBeenCalledTimes(1);
    expect(onRoute).toHaveBeenCalledWith({ name: 'play', gameId: 'snake' });
  });

  it('fires again on hashchange', () => {
    const onRoute = vi.fn();
    stop = startRouter(onRoute);
    onRoute.mockClear();
    window.location.hash = '#/play/breakout';
    window.dispatchEvent(new Event('hashchange'));
    expect(onRoute).toHaveBeenCalledWith({ name: 'play', gameId: 'breakout' });
  });

  it('stops listening once stopped', () => {
    const onRoute = vi.fn();
    stop = startRouter(onRoute);
    stop();
    onRoute.mockClear();
    window.location.hash = '#/play/snake';
    window.dispatchEvent(new Event('hashchange'));
    expect(onRoute).not.toHaveBeenCalled();
  });
});

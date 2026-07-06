import { describe, expect, it } from 'vitest';

// Phase 0 toolchain smoke test: proves vitest + jsdom environment run at all.
describe('toolchain', () => {
  it('runs tests', () => {
    expect(1 + 1).toBe(2);
  });

  it('has a DOM (jsdom environment)', () => {
    const el = document.createElement('div');
    el.textContent = 'ok';
    expect(el.textContent).toBe('ok');
  });
});

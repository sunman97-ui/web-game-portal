import { describe, expect, it } from 'vitest';
import { PITCH_TEXTURE_SIZE, xToCanvas, zToCanvas } from '../../src/games/striker/render/models';

describe('pitch texture world -> canvas mapping', () => {
  it('maps the goal line (z = -11) to 65% down the canvas', () => {
    expect(zToCanvas(-11)).toBe(PITCH_TEXTURE_SIZE * 0.65);
  });

  it('maps the near edge (z = +10) to the canvas bottom', () => {
    expect(zToCanvas(10)).toBe(PITCH_TEXTURE_SIZE);
  });

  it('maps the far edge (z = -50) to the canvas top', () => {
    expect(zToCanvas(-50)).toBe(0);
  });

  it('maps world x = 0 to the horizontal centre of the canvas', () => {
    expect(xToCanvas(0)).toBe(PITCH_TEXTURE_SIZE / 2);
  });

  it('maps the touchlines (x = +/-20) symmetrically about the centre', () => {
    const left = xToCanvas(-20);
    const right = xToCanvas(20);
    expect(right - PITCH_TEXTURE_SIZE / 2).toBeCloseTo(PITCH_TEXTURE_SIZE / 2 - left);
  });
});

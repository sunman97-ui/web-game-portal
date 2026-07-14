import { describe, expect, it, vi } from 'vitest';
import { createBeeper } from '../src/platform/helpers/sound';
import type { AudioBus } from '../src/platform/game-api';

class FakeGain {
  gain = {
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  };
  connect = vi.fn();
}

class FakeOscillator {
  type = '';
  frequency = { value: 0 };
  connect = vi.fn();
  start = vi.fn();
  stop = vi.fn();
}

class FakeAudioContext {
  currentTime = 0;
  state = 'running';
  destination = {};
  resume = vi.fn();
  close = vi.fn(() => {
    this.state = 'closed';
    return Promise.resolve();
  });
  createGain = vi.fn(() => new FakeGain());
  createOscillator = vi.fn(() => new FakeOscillator());
}

function makeAudio(muted: boolean): AudioBus {
  return {
    muted,
    onMuteChange: () => () => {},
  };
}

describe('createBeeper', () => {
  it('does nothing while muted', () => {
    const ctorSpy = vi.fn(() => new FakeAudioContext());
    vi.stubGlobal('AudioContext', ctorSpy);
    const beeper = createBeeper(makeAudio(true));
    beeper.play(440, 100);
    expect(ctorSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('plays a tone through an oscillator when unmuted', () => {
    const fake = new FakeAudioContext();
    vi.stubGlobal('AudioContext', vi.fn(() => fake));
    const beeper = createBeeper(makeAudio(false));
    beeper.play(440, 100);
    expect(fake.createOscillator).toHaveBeenCalledTimes(1);
    expect(fake.createGain).toHaveBeenCalledTimes(1);
    const osc = fake.createOscillator.mock.results[0].value as FakeOscillator;
    expect(osc.frequency.value).toBe(440);
    expect(osc.start).toHaveBeenCalledTimes(1);
    expect(osc.stop).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('reuses the same AudioContext across calls', () => {
    const ctorSpy = vi.fn(() => new FakeAudioContext());
    vi.stubGlobal('AudioContext', ctorSpy);
    const beeper = createBeeper(makeAudio(false));
    beeper.play(440, 100);
    beeper.play(440, 100);
    expect(ctorSpy).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('dispose closes the AudioContext and is safe to call twice or before play', () => {
    const fake = new FakeAudioContext();
    vi.stubGlobal('AudioContext', vi.fn(() => fake));
    const beeper = createBeeper(makeAudio(false));
    beeper.dispose(); // before play: nothing to close, must not throw
    expect(fake.close).not.toHaveBeenCalled();
    beeper.play(440, 100);
    beeper.dispose();
    expect(fake.close).toHaveBeenCalledTimes(1);
    beeper.dispose(); // second call: context gone, must not throw
    expect(fake.close).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('a fresh context is created if played again after dispose', () => {
    const ctorSpy = vi.fn(() => new FakeAudioContext());
    vi.stubGlobal('AudioContext', ctorSpy);
    const beeper = createBeeper(makeAudio(false));
    beeper.play(440, 100);
    beeper.dispose();
    beeper.play(440, 100);
    expect(ctorSpy).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });

  it('ignores zero, negative and non-finite durations', () => {
    const ctorSpy = vi.fn(() => new FakeAudioContext());
    vi.stubGlobal('AudioContext', ctorSpy);
    const beeper = createBeeper(makeAudio(false));
    beeper.play(440, 0);
    beeper.play(440, -50);
    beeper.play(440, NaN);
    expect(ctorSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

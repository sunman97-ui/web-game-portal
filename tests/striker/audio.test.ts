import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import type { AudioBus } from '../../src/platform/game-api';
import { createStrikerAudio } from '../../src/games/striker/audio';

// --- Fakes ---

const mockOscConnect = vi.fn();
const mockOscStart = vi.fn();
const mockOscStop = vi.fn();
const mockGainConnect = vi.fn();

function createMockOscillator(): OscillatorNode {
  return {
    type: 'sine' as OscillatorType,
    frequency: { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() } as unknown as AudioParam,
    connect: mockOscConnect,
    start: mockOscStart,
    stop: mockOscStop,
  } as unknown as OscillatorNode;
}

function createMockGainNode(): GainNode {
  return {
    gain: {
      value: 0,
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
    } as unknown as AudioParam,
    connect: mockGainConnect,
  } as unknown as GainNode;
}

function createMockBufferSource(): AudioBufferSourceNode {
  return {
    buffer: null,
    connect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  } as unknown as AudioBufferSourceNode;
}

function createMockBiquadFilter(): BiquadFilterNode {
  return {
    type: 'bandpass' as BiquadFilterType,
    frequency: { value: 0 } as unknown as AudioParam,
    Q: { value: 0 } as unknown as AudioParam,
    connect: vi.fn(),
  } as unknown as BiquadFilterNode;
}

let mockAudioContext: {
  currentTime: number;
  state: AudioContextState;
  destination: AudioDestinationNode;
  createOscillator: ReturnType<typeof vi.fn>;
  createGain: ReturnType<typeof vi.fn>;
  createBufferSource: ReturnType<typeof vi.fn>;
  createBiquadFilter: ReturnType<typeof vi.fn>;
  createBuffer: ReturnType<typeof vi.fn>;
  resume: ReturnType<typeof vi.fn>;
  suspend: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
};

function createMockAudioBus(muted = false): AudioBus & { _setMuted: (m: boolean) => void } {
  const listeners = new Set<(muted: boolean) => void>();
  let mutedState = muted;
  return {
    get muted() { return mutedState; },
    onMuteChange(listener: (muted: boolean) => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    _setMuted(m: boolean) {
      mutedState = m;
      for (const fn of listeners) fn(m);
    },
  };
}

// --- Tests ---

describe('striker audio', () => {
  let audioBus: ReturnType<typeof createMockAudioBus>;

  beforeEach(() => {
    vi.clearAllMocks();

    mockAudioContext = {
      currentTime: 0,
      state: 'running' as AudioContextState,
      destination: {} as AudioDestinationNode,
      createOscillator: vi.fn(() => createMockOscillator()),
      createGain: vi.fn(() => createMockGainNode()),
      createBufferSource: vi.fn(() => createMockBufferSource()),
      createBiquadFilter: vi.fn(() => createMockBiquadFilter()),
      createBuffer: vi.fn((_ch: number, len: number, sr: number) => ({
        numberOfChannels: _ch,
        length: len,
        sampleRate: sr,
        getChannelData: () => new Float32Array(len),
      })),
      resume: vi.fn(function (this: { state: AudioContextState }) {
        this.state = 'running';
        return Promise.resolve();
      }),
      suspend: vi.fn(function (this: { state: AudioContextState }) {
        this.state = 'suspended';
        return Promise.resolve();
      }),
      close: vi.fn().mockResolvedValue(undefined),
    };

    vi.stubGlobal('AudioContext', vi.fn(() => mockAudioContext));
    audioBus = createMockAudioBus();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('creates an AudioContext lazily on first play', () => {
    const sfx = createStrikerAudio(audioBus);
    expect(mockAudioContext.createOscillator).toHaveBeenCalledTimes(0);

    sfx.kick();

    expect(mockAudioContext.createOscillator).toHaveBeenCalled();
    sfx.dispose();
  });

  it('no-ops when muted', () => {
    const muted = createMockAudioBus(true);
    const sfx = createStrikerAudio(muted);

    sfx.whistle();
    sfx.kick();
    sfx.goal();
    sfx.save();
    sfx.miss();
    sfx.woodwork();

    expect(mockAudioContext.createOscillator).toHaveBeenCalledTimes(0);
    sfx.dispose();
  });

  it('whistle() creates oscillator + LFO + gain nodes', () => {
    const sfx = createStrikerAudio(audioBus);
    sfx.whistle();

    // 2 oscillators (base + LFO) + 2 gains (LFO depth + envelope)
    expect(mockAudioContext.createOscillator).toHaveBeenCalledTimes(2);
    expect(mockAudioContext.createGain).toHaveBeenCalledTimes(2);
    sfx.dispose();
  });

  it('kick() creates oscillator + noise burst', () => {
    const sfx = createStrikerAudio(audioBus);
    sfx.kick();

    // 1 oscillator (thud) + 1 buffer source (noise crack) + 1 filter + 2 gains (thud + crack)
    expect(mockAudioContext.createOscillator).toHaveBeenCalledTimes(1);
    expect(mockAudioContext.createBufferSource).toHaveBeenCalledTimes(1);
    expect(mockAudioContext.createBiquadFilter).toHaveBeenCalledTimes(1);
    expect(mockAudioContext.createGain).toHaveBeenCalledTimes(2);
    sfx.dispose();
  });

  it('goal() creates noise source + filter + gain', () => {
    const sfx = createStrikerAudio(audioBus);
    sfx.goal();

    expect(mockAudioContext.createBufferSource).toHaveBeenCalledTimes(1);
    expect(mockAudioContext.createBiquadFilter).toHaveBeenCalledTimes(1);
    expect(mockAudioContext.createGain).toHaveBeenCalledTimes(1);
    sfx.dispose();
  });

  it('save() creates oscillator + noise burst', () => {
    const sfx = createStrikerAudio(audioBus);
    sfx.save();

    expect(mockAudioContext.createOscillator).toHaveBeenCalledTimes(1);
    expect(mockAudioContext.createBufferSource).toHaveBeenCalledTimes(1);
    sfx.dispose();
  });

  it('miss() creates noise source + filter + gain', () => {
    const sfx = createStrikerAudio(audioBus);
    sfx.miss();

    expect(mockAudioContext.createBufferSource).toHaveBeenCalledTimes(1);
    expect(mockAudioContext.createBiquadFilter).toHaveBeenCalledTimes(1);
    expect(mockAudioContext.createGain).toHaveBeenCalledTimes(1);
    sfx.dispose();
  });

  it('woodwork() creates 3 oscillators (ping + ring + thud)', () => {
    const sfx = createStrikerAudio(audioBus);
    sfx.woodwork();

    expect(mockAudioContext.createOscillator).toHaveBeenCalledTimes(3);
    expect(mockAudioContext.createGain).toHaveBeenCalledTimes(3);
    sfx.dispose();
  });

  it('dispose() closes AudioContext', () => {
    const sfx = createStrikerAudio(audioBus);
    sfx.kick(); // force context creation
    sfx.dispose();

    expect(mockAudioContext.close).toHaveBeenCalledTimes(1);
  });

  it('dispose() is safe to call multiple times', () => {
    const sfx = createStrikerAudio(audioBus);
    sfx.kick();
    sfx.dispose();
    sfx.dispose(); // should not throw

    expect(mockAudioContext.close).toHaveBeenCalledTimes(1);
  });

  it('suspend on mute, resume on unmute', () => {
    const sfx = createStrikerAudio(audioBus);
    sfx.kick(); // force context creation

    audioBus._setMuted(true);
    expect(mockAudioContext.suspend).toHaveBeenCalledTimes(1);

    audioBus._setMuted(false);
    expect(mockAudioContext.resume).toHaveBeenCalledTimes(1);

    sfx.dispose();
  });

  it('dispose unsubscribes from mute changes', () => {
    const sfx = createStrikerAudio(audioBus);
    sfx.kick();
    sfx.dispose();

    // Mute change after dispose should not call suspend
    mockAudioContext.suspend.mockClear();
    audioBus._setMuted(true);
    expect(mockAudioContext.suspend).toHaveBeenCalledTimes(0);
  });

  describe('radio', () => {
    let fetchSpy: ReturnType<typeof vi.fn>;
    let mockPlay: ReturnType<typeof vi.fn>;
    let mockPause: ReturnType<typeof vi.fn>;
    let capturedAudio: HTMLAudioElement | null;

    beforeEach(() => {
      capturedAudio = null;
      mockPlay = vi.fn().mockResolvedValue(undefined);
      mockPause = vi.fn();

      // Use a class-like mock so `new Audio(src)` properly binds `this`
      class MockAudio {
        src = '';
        volume = 1;
        loop = false;
        muted = false;
        play = mockPlay;
        pause = mockPause;
        constructor(src?: string) {
          if (src) this.src = src;
          capturedAudio = this as unknown as HTMLAudioElement;
        }
      }
      vi.stubGlobal('Audio', MockAudio);

      fetchSpy = vi.fn().mockResolvedValue({
        json: () =>
          Promise.resolve([
            { url_resolved: 'https://stream.example.com/football.mp3', lastcheckok: 1 },
            { url_resolved: 'https://stream.example.com/bad.mp3', lastcheckok: 0 },
          ]),
      });
      vi.stubGlobal('fetch', fetchSpy);
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('startRadio() fetches a station and creates an Audio element', async () => {
      const sfx = createStrikerAudio(audioBus);
      sfx.startRadio();

      // Wait for the full promise chain (fetch → json → find station → new Audio → play)
      await vi.waitFor(() => expect(mockPlay).toHaveBeenCalled());

      expect(capturedAudio).not.toBeNull();
      expect(capturedAudio!.src).toContain('stream.example.com/football.mp3');
      expect(capturedAudio!.volume).toBe(0.35); // RADIO_VOLUME
      expect(capturedAudio!.loop).toBe(true);

      sfx.dispose();
    });

    it('startRadio() is a no-op if already playing', async () => {
      const sfx = createStrikerAudio(audioBus);
      sfx.startRadio();
      await vi.waitFor(() => expect(mockPlay).toHaveBeenCalled());

      fetchSpy.mockClear();
      sfx.startRadio(); // second call — should not fetch again

      // Give microtasks time to settle
      await new Promise((r) => setTimeout(r, 10));
      expect(fetchSpy).toHaveBeenCalledTimes(0);

      sfx.dispose();
    });

    it('startRadio() ignores a second call while the first fetch is still in-flight', async () => {
      const sfx = createStrikerAudio(audioBus);
      sfx.startRadio();
      sfx.startRadio(); // before the first fetch's promise settles

      await vi.waitFor(() => expect(mockPlay).toHaveBeenCalled());
      expect(fetchSpy).toHaveBeenCalledTimes(1);

      sfx.dispose();
    });

    it('startRadio() handles fetch failure gracefully', async () => {
      fetchSpy.mockRejectedValue(new Error('network'));
      const sfx = createStrikerAudio(audioBus);

      // Should not throw
      sfx.startRadio();
      await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));

      expect(capturedAudio).toBeNull();
      sfx.dispose();
    });

    it('startRadio() handles no valid station gracefully', async () => {
      fetchSpy.mockResolvedValue({
        json: () => Promise.resolve([{ lastcheckok: 0 }]),
      });
      const sfx = createStrikerAudio(audioBus);

      sfx.startRadio();
      await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));

      expect(capturedAudio).toBeNull();
      sfx.dispose();
    });

    it('stopRadio() pauses and clears the element', async () => {
      const sfx = createStrikerAudio(audioBus);
      sfx.startRadio();
      await vi.waitFor(() => expect(mockPlay).toHaveBeenCalled());

      sfx.stopRadio();
      expect(mockPause).toHaveBeenCalledTimes(1);
      expect(capturedAudio!.src).toBe('');

      sfx.dispose();
    });

    it('radio respects mute state on creation', async () => {
      audioBus._setMuted(true);
      const sfx = createStrikerAudio(audioBus);
      sfx.startRadio();
      await vi.waitFor(() => expect(mockPlay).toHaveBeenCalled());

      expect(capturedAudio!.muted).toBe(true);

      sfx.dispose();
    });

    it('radio mute syncs on mute change', async () => {
      const sfx = createStrikerAudio(audioBus);
      sfx.startRadio();
      await vi.waitFor(() => expect(mockPlay).toHaveBeenCalled());

      audioBus._setMuted(true);
      expect(capturedAudio!.muted).toBe(true);

      audioBus._setMuted(false);
      expect(capturedAudio!.muted).toBe(false);

      sfx.dispose();
    });

    it('dispose() stops radio', async () => {
      const sfx = createStrikerAudio(audioBus);
      sfx.startRadio();
      await vi.waitFor(() => expect(mockPlay).toHaveBeenCalled());

      sfx.dispose();
      expect(mockPause).toHaveBeenCalled();
    });
  });
});

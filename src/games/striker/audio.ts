import type { AudioBus } from '../../platform/game-api';
import {
  SFX_WHISTLE_GAIN,
  SFX_KICK_GAIN,
  SFX_KICK_CRACK_GAIN,
  SFX_GOAL_GAIN,
  SFX_SAVE_GAIN,
  SFX_SAVE_CRACK_GAIN,
  SFX_MISS_GAIN,
  SFX_WOODWORK_GAIN,
  SFX_WOODWORK_RING_GAIN,
  SFX_WOODWORK_THUD_GAIN,
  RADIO_VOLUME,
  RADIO_FETCH_TIMEOUT_MS,
  RADIO_STATION_TAG,
  RADIO_STATION_CODEC,
  RADIO_STATION_LIMIT,
} from './logic/constants';

export interface StrikerAudio {
  whistle(): void;
  kick(): void;
  goal(): void;
  save(): void;
  miss(): void;
  woodwork(): void;
  startRadio(): void;
  stopRadio(): void;
  dispose(): void;
}

export type CreateAudio = (audio: AudioBus) => StrikerAudio;

/**
 * Create a white noise buffer (1 second, mono) shared across all noise-based sounds.
 */
function createNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = sampleRate;
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

/**
 * Play a noise burst through a bandpass filter with an envelope.
 */
function playNoiseBurst(
  ctx: AudioContext,
  noiseBuffer: AudioBuffer,
  centerFreq: number,
  q: number,
  gain: number,
  durationMs: number,
): void {
  const now = ctx.currentTime;
  const duration = durationMs / 1000;

  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = centerFreq;
  filter.Q.value = q;

  const gainNode = ctx.createGain();
  gainNode.gain.setValueAtTime(gain, now);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  source.connect(filter);
  filter.connect(gainNode);
  gainNode.connect(ctx.destination);
  source.start(now);
  source.stop(now + duration);
}

/**
 * Play a noise-based sound with attack/sustain/release envelope (for crowd sounds).
 */
function playCrowdNoise(
  ctx: AudioContext,
  noiseBuffer: AudioBuffer,
  centerFreq: number,
  q: number,
  gain: number,
  attackMs: number,
  sustainMs: number,
  releaseMs: number,
): void {
  const now = ctx.currentTime;
  const attack = attackMs / 1000;
  const sustain = sustainMs / 1000;
  const release = releaseMs / 1000;
  const total = attack + sustain + release;

  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = centerFreq;
  filter.Q.value = q;

  const gainNode = ctx.createGain();
  gainNode.gain.setValueAtTime(0.0001, now);
  gainNode.gain.linearRampToValueAtTime(gain, now + attack);
  gainNode.gain.setValueAtTime(gain, now + attack + sustain);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, now + total);

  source.connect(filter);
  filter.connect(gainNode);
  gainNode.connect(ctx.destination);
  source.start(now);
  source.stop(now + total);
}

export function createStrikerAudio(audio: AudioBus): StrikerAudio {
  let ctx: AudioContext | undefined;
  let noiseBuffer: AudioBuffer | undefined;
  let unsubscribe: (() => void) | null = null;
  let radioEl: HTMLAudioElement | null = null;
  let radioAbort: AbortController | null = null;
  let radioStarting = false;

  function ensureContext(): AudioContext | undefined {
    if (audio.muted) return undefined;
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function ensureNoise(): AudioBuffer | undefined {
    const c = ensureContext();
    if (!c) return undefined;
    noiseBuffer ??= createNoiseBuffer(c);
    return noiseBuffer;
  }

  // Subscribe to mute changes
  unsubscribe = audio.onMuteChange((muted) => {
    if (muted && ctx && ctx.state !== 'closed') {
      ctx.suspend().catch(() => {});
    } else if (!muted && ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (radioEl) {
      radioEl.muted = muted;
    }
  });

  function stopRadio(): void {
    radioStarting = false;
    if (radioAbort) {
      radioAbort.abort();
      radioAbort = null;
    }
    if (radioEl) {
      radioEl.pause();
      radioEl.src = '';
      radioEl = null;
    }
  }

  return {
    whistle() {
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;

      // Base tone
      const osc = c.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2200, now);

      // Vibrato LFO
      const lfo = c.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 25;
      const lfoGain = c.createGain();
      lfoGain.gain.value = 200;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      // Envelope
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(SFX_WHISTLE_GAIN, now + 0.005);
      gain.gain.setValueAtTime(SFX_WHISTLE_GAIN, now + 0.3);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.38);
      lfo.start(now);
      lfo.stop(now + 0.38);
    },

    kick() {
      const c = ensureContext();
      const noise = ensureNoise();
      if (!c || !noise) return;
      const now = c.currentTime;

      // Layer 1: thud — descending sine sweep
      const osc = c.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(200, now);
      osc.frequency.exponentialRampToValueAtTime(60, now + 0.08);
      const oscGain = c.createGain();
      oscGain.gain.setValueAtTime(SFX_KICK_GAIN, now);
      oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      osc.connect(oscGain);
      oscGain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.08);

      // Layer 2: crack — noise burst
      playNoiseBurst(c, noise, 2000, 1, SFX_KICK_CRACK_GAIN, 12);
    },

    goal() {
      const noise = ensureNoise();
      const c = ensureContext();
      if (!c || !noise) return;
      playCrowdNoise(c, noise, 600, 0.8, SFX_GOAL_GAIN, 200, 1200, 800);
    },

    save() {
      const c = ensureContext();
      const noise = ensureNoise();
      if (!c || !noise) return;
      const now = c.currentTime;

      // Layer 1: dull thud
      const osc = c.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 150;
      const oscGain = c.createGain();
      oscGain.gain.setValueAtTime(SFX_SAVE_GAIN, now);
      oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      osc.connect(oscGain);
      oscGain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.06);

      // Layer 2: noise crack
      playNoiseBurst(c, noise, 800, 1, SFX_SAVE_CRACK_GAIN, 10);
    },

    miss() {
      const noise = ensureNoise();
      const c = ensureContext();
      if (!c || !noise) return;
      playCrowdNoise(c, noise, 300, 1.2, SFX_MISS_GAIN, 80, 400, 500);
    },

    woodwork() {
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;

      // Layer 1: metallic ping
      const ping = c.createOscillator();
      ping.type = 'sine';
      ping.frequency.value = 1800;
      const pingGain = c.createGain();
      pingGain.gain.setValueAtTime(SFX_WOODWORK_GAIN, now);
      pingGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
      ping.connect(pingGain);
      pingGain.connect(c.destination);
      ping.start(now);
      ping.stop(now + 0.1);

      // Layer 2: higher ring
      const ring = c.createOscillator();
      ring.type = 'sine';
      ring.frequency.value = 2400;
      const ringGain = c.createGain();
      ringGain.gain.setValueAtTime(SFX_WOODWORK_RING_GAIN, now);
      ringGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
      ring.connect(ringGain);
      ringGain.connect(c.destination);
      ring.start(now);
      ring.stop(now + 0.2);

      // Layer 3: low thud
      const thud = c.createOscillator();
      thud.type = 'sine';
      thud.frequency.value = 120;
      const thudGain = c.createGain();
      thudGain.gain.setValueAtTime(SFX_WOODWORK_THUD_GAIN, now);
      thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
      thud.connect(thudGain);
      thudGain.connect(c.destination);
      thud.start(now);
      thud.stop(now + 0.04);
    },

    startRadio() {
      if (radioEl || radioStarting) return; // already playing or already starting

      radioStarting = true;
      radioAbort = new AbortController();
      const timeout = setTimeout(() => radioAbort?.abort(), RADIO_FETCH_TIMEOUT_MS);

      const apiUrl = new URL('https://de1.api.radio-browser.info/json/stations/search');
      apiUrl.searchParams.set('tag', RADIO_STATION_TAG);
      apiUrl.searchParams.set('codec', RADIO_STATION_CODEC);
      apiUrl.searchParams.set('limit', String(RADIO_STATION_LIMIT));
      apiUrl.searchParams.set('order', 'votes');
      apiUrl.searchParams.set('reverse', 'true');
      apiUrl.searchParams.set('hidebroken', 'true');

      fetch(apiUrl, { signal: radioAbort.signal })
        .then((res) => res.json())
        .then((stations: Array<{ url_resolved: string; lastcheckok: number }>) => {
          const station = stations.find((s) => s.lastcheckok === 1);
          if (!station) return;

          const el = new Audio(station.url_resolved);
          el.volume = RADIO_VOLUME;
          el.loop = true;
          el.muted = audio.muted;
          el.play().catch(() => {});
          radioEl = el;
        })
        .catch(() => {})
        .finally(() => {
          clearTimeout(timeout);
          radioStarting = false;
        });
    },

    stopRadio,

    dispose() {
      // Stop radio first (before AudioContext)
      stopRadio();

      if (unsubscribe) {
        unsubscribe();
        unsubscribe = null;
      }
      if (ctx && ctx.state !== 'closed') void ctx.close();
      ctx = undefined;
      noiseBuffer = undefined;
    },
  };
}

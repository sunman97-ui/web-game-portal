import type { ScopedStorage } from './game-api';

const ENVELOPE_VERSION = 1;

interface Envelope {
  v: number;
  data: unknown;
}

/**
 * localStorage-backed ScopedStorage (PLAN.md §3).
 *
 * Every value is written as an envelope `{ v, data }`. On version mismatch or
 * corruption the value is discarded — stale data must never crash a game.
 * (Accepted trade-off: a discard loses old best scores.)
 */
class LocalScopedStorage implements ScopedStorage {
  constructor(private readonly prefix: string) {}

  get<T>(key: string): T | undefined {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(this.prefix + key);
    } catch {
      return undefined; // storage disabled (private mode etc.)
    }
    if (raw === null) return undefined;
    try {
      const envelope = JSON.parse(raw) as Envelope;
      if (typeof envelope !== 'object' || envelope === null || envelope.v !== ENVELOPE_VERSION) {
        this.remove(key); // incompatible or foreign value: discard
        return undefined;
      }
      return envelope.data as T;
    } catch {
      this.remove(key); // corrupted JSON: discard
      return undefined;
    }
  }

  set<T>(key: string, value: T): void {
    const envelope: Envelope = { v: ENVELOPE_VERSION, data: value };
    try {
      localStorage.setItem(this.prefix + key, JSON.stringify(envelope));
    } catch {
      // quota exceeded / storage disabled — persistence is best-effort
    }
  }

  remove(key: string): void {
    try {
      localStorage.removeItem(this.prefix + key);
    } catch {
      // ignore
    }
  }
}

/** Storage handed to a game: keys auto-prefixed `gp:<gameId>:`. */
export function createGameStorage(gameId: string): ScopedStorage {
  return new LocalScopedStorage(`gp:${gameId}:`);
}

/** Shell-internal storage (global mute, best scores): keys prefixed `gp:shell:`. */
export function createShellStorage(): ScopedStorage {
  return new LocalScopedStorage('gp:shell:');
}

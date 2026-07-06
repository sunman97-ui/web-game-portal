/**
 * The game contract (PLAN.md §2.3) — the heart of the design.
 *
 * Every game implements this; the shell knows nothing else about a game.
 * The contract is fluid through Phase 2 and frozen at the end of Phase 3
 * (git tag `contract-v1`).
 */

export interface GameManifest {
  /** kebab-case, MUST equal folder name (test-enforced) */
  id: string;
  title: string;
  /** one line, shown on the catalogue tile */
  description: string;
  /** e.g. ['arcade', 'puzzle'] */
  tags: string[];
  /** human-readable, e.g. "Arrows to steer" */
  controls: string;
  /** the shell sizes the stage from this, e.g. 4 / 3 */
  aspectRatio: number;
  version: string;
}

export interface ScopedStorage {
  /** Returns undefined when absent, corrupted, or written by an incompatible version. */
  get<T>(key: string): T | undefined;
  set<T>(key: string, value: T): void;
  remove(key: string): void;
}

export interface AudioBus {
  /** Global mute flag, persisted by the shell. Check before making noise. */
  readonly muted: boolean;
  /** Subscribe to mute changes. Returns an unsubscribe function. */
  onMuteChange(listener: (muted: boolean) => void): () => void;
}

export interface GameContext {
  /** Fresh element per mount; the game owns its children. */
  container: HTMLElement;
  /** Keys auto-prefixed "gp:<gameId>:" */
  storage: ScopedStorage;
  /** Respects global mute. */
  audio: AudioBus;
  /** Report the current score; the shell tracks the best per game. */
  reportScore(score: number): void;
  /** Ask the shell to return to the catalogue. */
  requestExit(): void;
}

export interface GameInstance {
  start(): void;
  /** Shell calls on tab blur / pause menu. */
  pause(): void;
  resume(): void;
  resize?(width: number, height: number): void;
  /** MUST cancel RAF + remove all listeners. */
  destroy(): void;
}

export type GameFactory = (ctx: GameContext) => GameInstance | Promise<GameInstance>;

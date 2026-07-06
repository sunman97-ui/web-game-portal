import type { GameFactory, GameManifest } from './game-api';

/**
 * Auto-discovery (PLAN.md §2.1): manifests are globbed eagerly (tiny static
 * data → the catalogue), game entries lazily (each game is its own
 * code-split chunk, downloaded only when played). Folders starting with `_`
 * (e.g. `_template`) are excluded.
 */

export interface GameEntry {
  manifest: GameManifest;
  /** Lazy — the game's chunk is downloaded on first call. */
  loadGame(): Promise<GameFactory>;
}

export interface Registry {
  /** Valid games, sorted by title. */
  entries: GameEntry[];
  /** Discovery problems (invalid manifests, missing index.ts, duplicate ids). */
  problems: string[];
}

const KEBAB_CASE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Runtime manifest validation. Returns a list of problems (empty = valid). */
export function validateManifest(value: unknown, folderId: string): string[] {
  if (typeof value !== 'object' || value === null) {
    return [`games/${folderId}: manifest default export is not an object`];
  }
  const m = value as Partial<GameManifest>;
  const problems: string[] = [];
  if (typeof m.id !== 'string' || !KEBAB_CASE.test(m.id)) {
    problems.push(`id must be a kebab-case string, got ${JSON.stringify(m.id)}`);
  }
  if (m.id !== folderId) {
    problems.push(`id ${JSON.stringify(m.id)} must equal folder name "${folderId}"`);
  }
  if (typeof m.title !== 'string' || m.title.trim() === '') {
    problems.push('title must be a non-empty string');
  }
  if (typeof m.description !== 'string' || m.description.trim() === '') {
    problems.push('description must be a non-empty string');
  }
  if (!Array.isArray(m.tags) || !m.tags.every((t) => typeof t === 'string')) {
    problems.push('tags must be an array of strings');
  }
  if (typeof m.controls !== 'string' || m.controls.trim() === '') {
    problems.push('controls must be a non-empty string');
  }
  if (typeof m.aspectRatio !== 'number' || !Number.isFinite(m.aspectRatio) || m.aspectRatio <= 0) {
    problems.push('aspectRatio must be a positive finite number');
  }
  if (typeof m.version !== 'string' || m.version.trim() === '') {
    problems.push('version must be a non-empty string');
  }
  return problems.map((p) => `games/${folderId}: ${p}`);
}

// Eager: manifest.ts files are static data only — this is the catalogue.
const manifestModules = import.meta.glob(['../games/*/manifest.ts', '!**/_*/**'], {
  eager: true,
  import: 'default',
});

// Lazy: each game's index.ts becomes its own chunk.
const gameModules = import.meta.glob<GameFactory>(['../games/*/index.ts', '!**/_*/**'], {
  import: 'default',
});

function folderIdOf(globPath: string): string {
  const parts = globPath.split('/');
  return parts[parts.length - 2] ?? '';
}

/** Build the registry from the glob results. Invalid games are skipped, never fatal. */
export function buildRegistry(): Registry {
  const entries: GameEntry[] = [];
  const problems: string[] = [];
  const seen = new Set<string>();

  for (const [path, manifest] of Object.entries(manifestModules)) {
    const folderId = folderIdOf(path);
    const manifestProblems = validateManifest(manifest, folderId);
    if (manifestProblems.length > 0) {
      problems.push(...manifestProblems);
      continue;
    }
    const valid = manifest as GameManifest;
    if (seen.has(valid.id)) {
      problems.push(`games/${folderId}: duplicate game id "${valid.id}"`);
      continue;
    }
    const loader = gameModules[path.replace(/manifest\.ts$/, 'index.ts')];
    if (!loader) {
      problems.push(`games/${folderId}: manifest.ts present but index.ts missing`);
      continue;
    }
    seen.add(valid.id);
    entries.push({ manifest: valid, loadGame: loader });
  }

  entries.sort((a, b) => a.manifest.title.localeCompare(b.manifest.title));
  return { entries, problems };
}

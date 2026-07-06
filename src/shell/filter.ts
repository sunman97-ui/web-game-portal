import type { GameManifest } from '../platform/game-api';

/**
 * Pure catalogue filtering — kept DOM-free so it unit-tests like game logic.
 * Query matches title or description (case-insensitive substring); active
 * tags must ALL be present on a game (AND semantics — selecting 'arcade' and
 * 'puzzle' shows games that are both).
 */
export function filterManifests(
  manifests: GameManifest[],
  query: string,
  activeTags: ReadonlySet<string>,
): GameManifest[] {
  const q = query.trim().toLowerCase();
  return manifests.filter((m) => {
    if (q && !m.title.toLowerCase().includes(q) && !m.description.toLowerCase().includes(q)) {
      return false;
    }
    for (const tag of activeTags) if (!m.tags.includes(tag)) return false;
    return true;
  });
}

/** All tags across manifests, deduplicated, alphabetical. */
export function collectTags(manifests: GameManifest[]): string[] {
  return [...new Set(manifests.flatMap((m) => m.tags))].sort();
}

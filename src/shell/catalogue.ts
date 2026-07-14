import type { GameEntry } from '../platform/registry';
import { collectTags, filterManifests } from './filter';
import { routeToHash } from './router';

/**
 * Catalogue: live search + tag chips (AND-combined), keyboard-friendly tiles.
 * Filtering logic lives in filter.ts (pure, unit-tested); this file only
 * renders and wires events.
 */

export interface CatalogueDeps {
  /** Best score for a game id, or 0. Shown on the tile. */
  getBest(gameId: string): number;
  /** Tile to focus after render (e.g. the game the player just exited). */
  focusGameId?: string;
}

/** Deterministic accent hue per game id — stands in for real thumbnails. */
function accentHue(id: string): number {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

export function renderCatalogue(
  root: HTMLElement,
  entries: GameEntry[],
  deps: CatalogueDeps,
): void {
  root.innerHTML = '';

  if (entries.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'catalogue-empty';
    empty.textContent = 'No games yet — drop one into src/games/.';
    root.append(empty);
    return;
  }

  const manifests = entries.map((e) => e.manifest);
  let query = '';
  const activeTags = new Set<string>();

  // Toolbar: search + tag chips
  const toolbar = document.createElement('div');
  toolbar.className = 'catalogue-toolbar';

  const search = document.createElement('input');
  search.type = 'search';
  search.className = 'catalogue-search';
  search.placeholder = 'Search games…';
  search.setAttribute('aria-label', 'Search games');
  search.addEventListener('input', () => {
    query = search.value;
    renderGrid();
  });

  const chips = document.createElement('div');
  chips.className = 'catalogue-chips';
  chips.setAttribute('role', 'group');
  chips.setAttribute('aria-label', 'Filter by tag');
  for (const tag of collectTags(manifests)) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    chip.textContent = tag;
    chip.setAttribute('aria-pressed', 'false');
    chip.addEventListener('click', () => {
      const active = activeTags.has(tag);
      if (active) activeTags.delete(tag);
      else activeTags.add(tag);
      chip.setAttribute('aria-pressed', String(!active));
      chip.classList.toggle('chip-active', !active);
      renderGrid();
    });
    chips.append(chip);
  }

  toolbar.append(search, chips);

  const gridHost = document.createElement('div');
  root.append(toolbar, gridHost);

  function renderGrid(): void {
    gridHost.innerHTML = '';
    const visible = filterManifests(manifests, query, activeTags);

    if (visible.length === 0) {
      const none = document.createElement('p');
      none.className = 'catalogue-empty';
      none.textContent = 'No games match — try clearing the search or tags.';
      gridHost.append(none);
      return;
    }

    const grid = document.createElement('div');
    grid.className = 'catalogue';
    grid.setAttribute('role', 'list');
    for (const manifest of visible) {
      const tile = document.createElement('a');
      tile.className = 'tile';
      tile.href = routeToHash({ name: 'play', gameId: manifest.id });
      tile.dataset.gameId = manifest.id;
      tile.setAttribute('role', 'listitem');
      tile.setAttribute('aria-label', `Play ${manifest.title}. ${manifest.description}`);

      const art = document.createElement('div');
      art.className = 'tile-art';
      const hue = accentHue(manifest.id);
      art.style.background = `linear-gradient(135deg, hsl(${hue} 85% 55%), hsl(${(hue + 50) % 360} 80% 30%))`;
      art.textContent = manifest.title.charAt(0).toUpperCase();
      art.setAttribute('aria-hidden', 'true');

      const body = document.createElement('div');
      body.className = 'tile-body';
      const title = document.createElement('h2');
      title.textContent = manifest.title;
      const description = document.createElement('p');
      description.textContent = manifest.description;

      const meta = document.createElement('div');
      meta.className = 'tile-meta';
      const tagsSpan = document.createElement('span');
      tagsSpan.className = 'tile-meta-tags';
      tagsSpan.textContent = manifest.tags.join(' · ');
      meta.append(tagsSpan);

      const best = deps.getBest(manifest.id);
      if (best > 0) {
        const bestSpan = document.createElement('span');
        bestSpan.className = 'tile-meta-best';
        bestSpan.textContent = `Best ${best}`;
        meta.append(bestSpan);
      }

      body.append(title, description, meta);
      tile.append(art, body);
      grid.append(tile);
    }
    gridHost.append(grid);
  }

  renderGrid();

  if (deps.focusGameId) {
    const target = gridHost.querySelector<HTMLElement>(
      `[data-game-id="${deps.focusGameId}"]`,
    );
    target?.focus();
  }
}

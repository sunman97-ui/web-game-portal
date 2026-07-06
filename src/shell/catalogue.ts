import type { GameEntry } from '../platform/registry';
import { routeToHash } from './router';

/** Barebones tile grid (search/tag filter arrive in Phase 4). */
export function renderCatalogue(root: HTMLElement, entries: GameEntry[]): void {
  root.innerHTML = '';

  if (entries.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'catalogue-empty';
    empty.textContent = 'No games yet — drop one into src/games/.';
    root.append(empty);
    return;
  }

  const grid = document.createElement('div');
  grid.className = 'catalogue';
  for (const { manifest } of entries) {
    const tile = document.createElement('a');
    tile.className = 'tile';
    tile.href = routeToHash({ name: 'play', gameId: manifest.id });

    const title = document.createElement('h2');
    title.textContent = manifest.title;
    const description = document.createElement('p');
    description.textContent = manifest.description;
    const tags = document.createElement('p');
    tags.className = 'tile-tags';
    tags.textContent = manifest.tags.join(' · ');

    tile.append(title, description, tags);
    grid.append(tile);
  }
  root.append(grid);
}

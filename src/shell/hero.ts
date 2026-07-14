import type { GameEntry } from '../platform/registry';
import { routeToHash } from './router';

/**
 * Homepage hero: a single featured game banner above the catalogue.
 * Pure presentation — reuses the same GameEntry/manifest shape as the
 * catalogue, so it needs no new data source.
 */

/** Prefer a flashier tag if one exists (keeps the hero fresh as games are added). */
const PRIORITY_TAGS = ['3d', 'sports'];

export function pickFeatured(entries: GameEntry[]): GameEntry | undefined {
  for (const tag of PRIORITY_TAGS) {
    const match = entries.find((e) => e.manifest.tags.includes(tag));
    if (match) return match;
  }
  return entries[0];
}

export function renderHero(root: HTMLElement, entry: GameEntry): void {
  const hero = document.createElement('section');
  hero.className = 'hero';

  const ball = document.createElement('div');
  ball.className = 'hero-decor-ball';
  ball.setAttribute('aria-hidden', 'true');

  const ring = document.createElement('div');
  ring.className = 'hero-decor-ring';
  ring.setAttribute('aria-hidden', 'true');

  const content = document.createElement('div');
  content.className = 'hero-content';

  const badge = document.createElement('span');
  badge.className = 'hero-badge';
  badge.textContent = 'Featured Game';

  const title = document.createElement('h1');
  title.className = 'hero-title';
  title.textContent = entry.manifest.title;

  const description = document.createElement('p');
  description.className = 'hero-description';
  description.textContent = entry.manifest.description;

  const controls = document.createElement('p');
  controls.className = 'hero-controls';
  controls.textContent = entry.manifest.controls;

  const actions = document.createElement('div');
  actions.className = 'hero-actions';

  const cta = document.createElement('a');
  cta.className = 'hero-cta';
  cta.href = routeToHash({ name: 'play', gameId: entry.manifest.id });
  cta.innerHTML = '<span aria-hidden="true">\u25b6</span> Play Now';

  const tags = document.createElement('span');
  tags.className = 'hero-tags';
  tags.textContent = entry.manifest.tags.join(' \u00b7 ');

  actions.append(cta, tags);
  content.append(badge, title, description, controls, actions);
  hero.append(ball, ring, content);
  root.append(hero);
}

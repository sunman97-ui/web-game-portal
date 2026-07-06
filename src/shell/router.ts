/**
 * Hash router (PLAN.md §2.4): `#/` = catalogue, `#/play/<id>` = game.
 * Hash routing is deliberate — works on any static host with zero config.
 */

export type Route = { name: 'catalogue' } | { name: 'play'; gameId: string };

const PLAY_HASH = /^#\/play\/([a-z0-9]+(?:-[a-z0-9]+)*)$/;

export function parseHash(hash: string): Route {
  const match = PLAY_HASH.exec(hash);
  if (match) return { name: 'play', gameId: match[1] };
  return { name: 'catalogue' };
}

export function routeToHash(route: Route): string {
  return route.name === 'play' ? `#/play/${route.gameId}` : '#/';
}

export function navigate(route: Route): void {
  window.location.hash = routeToHash(route);
}

/** Start listening; fires immediately for the current hash. Returns a stop function. */
export function startRouter(onRoute: (route: Route) => void): () => void {
  const handler = (): void => onRoute(parseHash(window.location.hash));
  window.addEventListener('hashchange', handler);
  handler();
  return () => window.removeEventListener('hashchange', handler);
}

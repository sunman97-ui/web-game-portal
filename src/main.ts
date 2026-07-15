import './shell/theme.css';
import { ShellAudioBus } from './platform/audio';
import { buildRegistry } from './platform/registry';
import { createShellStorage } from './platform/storage';
import { renderCatalogue } from './shell/catalogue';
import { pickFeatured, renderHero } from './shell/hero';
import {
  openPauseMenu,
  renderOverlayBar,
  type OverlayHandle,
  type PauseMenuHandle,
} from './shell/overlay';
import { navigate, startRouter, type Route } from './shell/router';
import { bestScoreKey, createStage } from './shell/stage';

// Boot: registry → router → render (PLAN.md §2.2).

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('#app root element missing from index.html');

app.innerHTML = '';
const header = document.createElement('header');
header.className = 'shell-header';
const view = document.createElement('main');
view.className = 'shell-view';
app.append(header, view);

const registry = buildRegistry();
for (const problem of registry.problems) {
  console.error('[registry]', problem);
}

const shellStorage = createShellStorage();
const audio = new ShellAudioBus(shellStorage);

let overlay: OverlayHandle | null = null;
let pauseMenu: PauseMenuHandle | null = null;
/** The game the player last exited — its tile regains focus on the catalogue. */
let lastPlayedId: string | undefined;

function closePauseMenu(): void {
  pauseMenu?.close();
  pauseMenu = null;
}

function showPauseMenu(): void {
  if (pauseMenu) return;
  stage.pause();
  pauseMenu = openPauseMenu(app as HTMLElement, {
    audio,
    onResume: () => {
      closePauseMenu();
      stage.resume();
    },
    onExit: () => {
      closePauseMenu();
      navigate({ name: 'catalogue' });
    },
  });
}

const stage = createStage(view, {
  audio,
  shellStorage,
  onExit: () => navigate({ name: 'catalogue' }),
  onBestScore: (_gameId, best) => overlay?.setBest(best),
  onAutoPause: () => showPauseMenu(),
});

// P toggles the pause menu while a game is mounted. Bound once at shell
// level; games own their other keys (the menu's capture-phase trap keeps
// them from seeing anything while paused).
window.addEventListener('keydown', (event) => {
  if ((event.key === 'p' || event.key === 'P') && stage.mounted) {
    if (pauseMenu) {
      closePauseMenu();
      stage.resume();
    } else {
      showPauseMenu();
    }
  }
});

function renderHomeHeader(): void {
  header.innerHTML = '';
  const logo = document.createElement('img');
  logo.className = 'shell-logo';
  logo.src = '/logo.svg';
  logo.alt = '';
  logo.width = 42;
  logo.height = 42;
  logo.setAttribute('aria-hidden', 'true');
  const title = document.createElement('h1');
  title.className = 'shell-title';
  title.textContent = 'Play Base';
  header.append(logo, title);
}

function showRoute(route: Route): void {
  closePauseMenu();
  overlay?.dispose();
  overlay = null;
  stage.unmount();

  if (route.name === 'play') {
    const entry = registry.entries.find((e) => e.manifest.id === route.gameId);
    if (!entry) {
      navigate({ name: 'catalogue' });
      return;
    }
    lastPlayedId = entry.manifest.id;
    header.innerHTML = '';
    overlay = renderOverlayBar(
      header,
      {
        audio,
        onBack: () => navigate({ name: 'catalogue' }),
        onPause: () => showPauseMenu(),
      },
      {
        title: entry.manifest.title,
        controls: entry.manifest.controls,
        best: shellStorage.get<number>(bestScoreKey(entry.manifest.id)) ?? 0,
      },
    );
    void stage.mount(entry);
    return;
  }

  renderHomeHeader();
  view.innerHTML = '';

  const featured = pickFeatured(registry.entries);
  if (featured) renderHero(view, featured);

  const sectionTitle = document.createElement('h2');
  sectionTitle.className = 'catalogue-section-title';
  sectionTitle.textContent = 'Browse by genre';
  view.append(sectionTitle);

  const catalogueHost = document.createElement('div');
  view.append(catalogueHost);
  renderCatalogue(catalogueHost, registry.entries, {
    getBest: (gameId) => shellStorage.get<number>(bestScoreKey(gameId)) ?? 0,
    focusGameId: lastPlayedId,
  });
}

startRouter(showRoute);

import './shell/theme.css';
import { ShellAudioBus } from './platform/audio';
import { buildRegistry } from './platform/registry';
import { createShellStorage } from './platform/storage';
import { renderCatalogue } from './shell/catalogue';
import { renderOverlayBar, type OverlayHandle } from './shell/overlay';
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
const stage = createStage(view, {
  audio,
  shellStorage,
  onExit: () => navigate({ name: 'catalogue' }),
  onBestScore: (_gameId, best) => overlay?.setBest(best),
});

function renderHomeHeader(): void {
  header.innerHTML = '';
  const title = document.createElement('h1');
  title.className = 'shell-title';
  title.textContent = 'Web Game Portal';
  header.append(title);
}

function showRoute(route: Route): void {
  overlay?.dispose();
  overlay = null;
  stage.unmount();

  if (route.name === 'play') {
    const entry = registry.entries.find((e) => e.manifest.id === route.gameId);
    if (!entry) {
      navigate({ name: 'catalogue' });
      return;
    }
    header.innerHTML = '';
    overlay = renderOverlayBar(
      header,
      { audio, onBack: () => navigate({ name: 'catalogue' }) },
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
  renderCatalogue(view, registry.entries);
}

startRouter(showRoute);

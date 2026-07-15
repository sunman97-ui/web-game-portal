# Play Base

**Play Base** is a modern, Miniclip-style web game portal: browse a catalogue
of small games and play instantly in the browser — no installs, no accounts.
Built with Vite + TypeScript, no UI framework, static hosting only.

The core design goal: **adding a game touches zero shell code.** Drop a
folder into `src/games/`, implement a small contract, and it appears in the
catalogue automatically.

## Games

| Game | Description | Controls |
|---|---|---|
| Snake | Eat, grow, don't bite yourself. The classic. | Arrows / WASD to steer · Space to restart · Esc to exit |
| Breakout | Smash every brick — angle your bounces off the paddle. | Pointer or ←/→ to move · Space to launch/restart · Esc to exit |
| Minesweeper | Clear the board without setting off a mine. First click is always safe. | Click to reveal · Right-click to flag · Space to restart · Esc to exit |
| Fishing | Hook a fish, then mash Space before time runs out. | Space to reel, Enter to start/restart, Esc to exit |

## Quick start

Requires Node (version pinned in `.nvmrc`).

```powershell
npm install
npm run dev
```

Open the printed local URL and play. `#/` is the catalogue, `#/play/<id>`
opens a game directly.

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Typecheck, then build `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run test` | Run the Vitest suite |
| `npm run lint` | ESLint, including the shell/game boundary rule |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run check` | typecheck + lint + test — the exact gate CI will run |
| `npm run new-game -- --id my-game` | Scaffold a new game from `src/games/_template/` |

## Architecture

Three things make the catalogue self-assembling:

1. **A TypeScript contract** (`src/platform/game-api.ts`) that every game
   implements — a game that doesn't satisfy it doesn't build.
2. **Auto-discovery** via `import.meta.glob`: manifests load eagerly
   (catalogue data), game code loads lazily — one code-split chunk per game,
   downloaded only when played.
3. **A hard boundary rule**, enforced by ESLint: the shell never imports
   from inside a game folder, and games only import from `src/platform/`.

See [`PLAN.md`](./PLAN.md) for the full architecture, the frozen game
contract (`contract-v1`), and the phase-by-phase history. See
[`docs/adding-a-game.md`](./docs/adding-a-game.md) for the step-by-step
guide to adding a new game.

## Status

Local-only for now — no live deployment yet. See `PLAN.md` §4 and §6 for
the deploy plan (Cloudflare Pages or GitHub Pages; hash routing needs no
host configuration).

## Tech stack

Vite, TypeScript (`strict: true`), Vitest, ESLint (flat config) + Prettier.
No UI framework, no backend, no build-time game registry — every game is
discovered by the glob at build/dev time.

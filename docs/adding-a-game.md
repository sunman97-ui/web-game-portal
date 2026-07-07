# Adding a game

Adding a game touches only `src/games/<id>/` plus one test file. No shell
changes, ever — if you find yourself editing `src/shell/`, something is wrong.

This guide was written from the Minesweeper dry-run (scaffold to committed
game; the scaffold step itself took under a second).

## 1. Scaffold

```powershell
npm run new-game -- --id my-game
```

The id must be kebab-case and equal the folder name — a registry test enforces
this. The scaffolder copies `src/games/_template/` (a tiny working game) and
rewrites the id. Your game appears in the catalogue immediately (`npm run dev`).

## 2. The four files

| File | Job | Rule |
|---|---|---|
| `manifest.ts` | Catalogue tile data | Static data only, `satisfies GameManifest`, no game code |
| `logic.ts` | Game rules | Pure: state in → state out. No DOM, no canvas, no timers. Randomness comes in as an injectable `Rng` (`() => number`) so tests are deterministic |
| `renderer.ts` | Drawing | Thin: renders state, decides nothing. Canvas or DOM — the contract doesn't care (Minesweeper's "renderer" builds a CSS grid) |
| `index.ts` | Contract wiring | Implements `GameFactory` from `src/platform/game-api.ts` |

Games import nothing outside their folder except `src/platform/` — ESLint
enforces the boundary. Everything inside the folder is your private business.

## 3. Wiring patterns (learned from Snake, Breakout, Minesweeper, Fishing)

Pick the loop style that fits the game — all three work:

- **Fixed timestep** (Snake): `createLoop` + accumulator; clamp big deltas
  (~250 ms) so a restored tab doesn't fast-forward; reset the accumulator in
  `resume()`.
- **Continuous delta** (Breakout): `createLoop`, move by `delta`; sub-step
  inside logic if fast objects could tunnel.
- **No loop at all** (Minesweeper): plain event listeners; `start()` can be
  empty.

Non-negotiables:

- `destroy()` must cancel any RAF (`loop.stop()`), remove all listeners
  (`createInputBinder().dispose()` handles this), clear any intervals, and
  remove your DOM. The lifecycle test will catch you if you leak.
- Best score: call `ctx.reportScore(score)` when a run ends. The shell keeps
  the max per game. If your game is time-based (lower is better), report an
  inverted value (Minesweeper reports `999 - seconds`) and keep the raw best
  time in your own `ctx.storage`.
- `ctx.storage` is namespaced per game and survives revisits; treat `get`
  returning `undefined` as "start fresh" — stale data must never crash you.
- Check `ctx.audio.muted` (and subscribe to `onMuteChange`) before making noise.
- Keyboard conventions: Space restarts after game-over, Esc calls
  `ctx.requestExit()`.

## 4. Tests

Add `tests/<id>-logic.test.ts` (Vitest). Because `logic.ts` is pure, tests
need zero mocking: feed states in, assert states out, use a seeded RNG.
Cover the rules, the failure modes, and anything subtle (Snake tests that
moving into the just-vacated tail cell is legal; Minesweeper tests that the
first click is never a mine).

## 5. Definition of done

- [ ] `npm run check` green (typecheck + lint + all tests)
- [ ] Manifest valid; id == folder name; appears in catalogue
- [ ] Logic/render split respected (logic module imports nothing DOM-ish)
- [ ] Lifecycle clean: exit and remount repeatedly — no console errors, no
      double-speed loops, no ghost listeners
- [ ] Pause/resume works (tab blur and overlay)
- [ ] Best score persists across a page reload
- [ ] Playable at extreme viewport sizes (tiny window, huge monitor)
- [ ] Zero console errors during a full play session
- [ ] Committed as one logical unit (game folder + test)

## 6. Contract stability

`src/platform/game-api.ts` is frozen as of `contract-v1` (git tag). Games
target that contract; changing it requires explicit project-owner sign-off.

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
- [ ] **`pause()` clears any held-key state** (added 2026-07-14). While the pause
      menu is open the shell swallows every keyboard event — presses *and*
      releases — so a key held at the moment of pausing never delivers its
      release to you. If you track "is the left arrow down?", reset it in
      `pause()` or the game resumes still moving. See `breakout/index.ts`
      (`left = false; right = false`) and `striker/index.ts`
      (`inputState.aimDirection = 0`). Corollary: never make an action fire on
      key *release* alone and assume pause protects you — it does, but only
      because releases are swallowed; the state you kept from the press is yours
      to clean up.
- [ ] Best score persists across a page reload
- [ ] Playable at extreme viewport sizes (tiny window, huge monitor)
- [ ] Zero console errors during a full play session
- [ ] Committed as one logical unit (game folder + test)

## 6. Contract stability

`src/platform/game-api.ts` is frozen as of `contract-v1` (git tag). Games
target that contract; changing it requires explicit project-owner sign-off.

## Games with engines (3D / WebGL / WASM)

Contract-v1 supports engine-based games as-is — Striker (Three.js + rapier) shipped with zero shell or platform changes. If your game bundles an engine, follow these three conventions proven by the Striker spike (see docs/phase-7-assessment.md and docs/striker-plan.md for full history):

1. **Dependency-injection seam.** Structure your factory as `createGame(ctx, deps)` where `deps = { createRenderer, createPhysics, ... }` defaults to the real implementations, and the default export calls it with no deps. Engine init (e.g. `RAPIER.init()`, `new WebGLRenderer()`) must live INSIDE the injected implementations, never in the factory body — this is what makes your lifecycle test possible in jsdom with fakes instead of WebGL/WASM.

2. **Disposal checklist.** `destroy()` must, in order: stop the loop (cancels RAF); dispose the input binder and unsubscribe audio listeners; traverse the scene disposing every geometry, material (handle arrays), and texture; dispose the renderer then force GL context loss; free the physics world; remove all DOM children you appended. Your lifecycle test asserts each step via injected fakes — see tests/striker/ for the reference pattern.

3. **Tuning constants module.** Every gameplay/physics/animation constant lives in a single `logic/constants.ts`, imported everywhere including tests. Balance changes touch one file.

Known engine sharp edges (learned the hard way — see docs/striker-plan.md §4.3b): rapier emits no collision events unless a collider sets `ActiveEvents.COLLISION_EVENTS`; CCD does not reliably wake sensors, so make goal/trigger sensors thick and add positional fallbacks; rapier has no rolling resistance, so damp your bodies or they never settle; kinematic bodies move via `setNextKinematicTranslation` each step.

# Striker — Implementation Guide (Phase 6 vertical slice)

**Document steps completed:** 2026-07-08
**Phase 8a outcome (2026-07-13):** the procedural visuals this guide specified were replaced by the full visual upgrade — rigged characters, stadium, crowd, juice — per `docs/striker-visuals-plan.md` (M0–M5 all passed). Gameplay/physics from this guide unchanged apart from the deferred-launch timing exception and a value-identical constants substitution, both recorded there.

**Audience:** the implementing agent (Claude Code session). Follow this document exactly. Where this document and your own judgement conflict, this document wins; if it seems wrong, STOP and flag it to J instead of improvising.

**Context:** `PLAN.md` (repo root) is the project source of truth — read §2 (architecture), §3 (quality gates), and Phase 6 in §5 before writing any code. `CLAUDE.md` rules apply. This guide implements Phase 6 only.

---

## 0. Hard constraints — violating any of these fails the phase

1. **Touch only `src/games/striker/` and `tests/striker/`.** No shell changes, no platform changes, no edits to other games, no config changes. The only permitted exceptions are `package.json` + `package-lock.json` (dependencies, already installed by J) — do not add scripts or change any other field.
2. **Contract-v1 is frozen.** Implement `GameFactory`/`GameInstance` from `src/platform/game-api.ts` exactly as-is. Never edit that file.
3. **Imports:** game code imports only from within `src/games/striker/`, from `src/platform/`, and from npm packages (`three`, `@dimforge/rapier3d-compat`). Enforced — but by two mechanisms, not one (clarified 2026-07-14): ESLint blocks striker importing the shell or boot code (`eslint.config.js` zones); an import into *another game's* folder is not expressible as an ESLint zone and is caught by `tests/registry.test.ts` ("cross-game import boundary") instead. Do not weaken either.
4. **Logic/render split (PLAN.md §2.6):** files in `src/games/striker/logic/` must not import `three`, rapier, or any DOM/browser API. They are pure functions: state in → state out. All game rules live there.
5. **No new asset files.** All models are procedural (Three.js primitives). Do not download anything, do not add binaries to the repo.
6. **Stop at every CHECKPOINT** (defined per milestone below): run `npm run check`, report results and what you built, and wait for J's review before continuing. Commit per milestone with the message given in the checkpoint. Never batch milestones.
7. Do not run `npm install`, deploy, push, or create `*.diff` files. Windows/PowerShell environment — no bash syntax in any commands you suggest.

## 1. Prerequisites (done by J before you start — verify, don't do)

- `npm install three @dimforge/rapier3d-compat` and `npm install -D @types/three` completed (check `package.json`). Note: `three` never ships its own types — `@types/three` (version-matched to three) is required. `@dimforge/rapier3d-compat` ships its own types; never create ambient module declarations for either package.
- `npm run new-game -- --id striker` completed (check `src/games/striker/` exists with `manifest.ts`, `index.ts`, template files).
- `npm run check` green at your start. If any of these fail, STOP and report.

## 2. Platform API you code against (verified signatures — do not re-derive)

- **Contract** (`src/platform/game-api.ts`): factory `(ctx: GameContext) => GameInstance | Promise<GameInstance>`. `ctx` provides `container: HTMLElement` (fresh per mount, game owns children), `storage: ScopedStorage` (`get<T>(key): T | undefined`, `set<T>(key, value)`, `remove(key)` — values auto-enveloped and auto-prefixed `gp:striker:`; `get` returns `undefined` on absence/corruption, never throws), `audio: AudioBus` (`muted: boolean`, `onMuteChange(fn): unsubscribe`), `reportScore(score: number)`, `requestExit()`. Instance: `start()`, `pause()`, `resume()`, optional `resize(w, h)`, `destroy()`.
- **Loop** (`src/platform/helpers/loop.ts`): `createLoop((deltaMs: number) => void)` → `{ running, start(), stop() }`. Delta is clamped to 100 ms. Call `stop()` in `pause()` and `destroy()`.
- **Input** (`src/platform/helpers/input.ts`): `createInputBinder()` → `{ on(target, type, listener, options?), dispose() }`. Register EVERY listener through it; `dispose()` in `destroy()` removes all.
- **Async factory is supported** — rapier needs async init (see §4.3), so `createGame` may be async. The shell already handles unmount-during-async-factory (it will call `destroy()` on the resolved instance); your factory must still construct nothing irreversible before returning.
- Reference implementation of all conventions: `src/games/_template/index.ts`. Follow its shape.

## 3. Game specification

**Concept:** 3D penalty-shootout football game, behind-player camera, stylised low-poly look, with a light career progression layer. Manifest: `id: 'striker'`, `title: 'Striker'`, description one line, `tags: ['sports', '3d']`, `controls: '←/→ aim · Space (hold) power · Space at the moment of strike'` (adjust wording to actual final controls — **as shipped this reads `'←/→ aim · Space to confirm aim · Space again to lock power'`** (`src/games/striker/manifest.ts:8`): power is two discrete presses, not a hold. Corrected at post-8a hardening M2 (2026-07-13), when the missing key-repeat guard that made a hold *look* like it worked was fixed), `aspectRatio: 16 / 9`, `version: '0.1.0'`.

**Scene flow (state machine):** `menu → training | match → results → menu`. Training = untimed penalties, no stakes. Match = 5 penalties vs the AI keeper: **win with ≥ 3 goals; early decision as soon as goals ≥ 3 (win) or non-goals (saves + misses + woodwork-outs) ≥ 3 (loss). No sudden death — with 5 binary shots a tie cannot occur.** (Amended at M1 review — supersedes any earlier best-of-5/sudden-death wording.) Results screen applies the career tick and saves.

**Shot mechanic (three-stage, keyboard):**
1. *Aim:* ←/→ moves a target reticle across the goal mouth (continuous, eased). Enter/Space confirms → power stage.
2. *Power:* a meter oscillates 0→100→0 (~1.2 s cycle); Space locks it. Power maps to ball speed (range: weak roll → 28 m/s screamer). Power > 85 adds accuracy error (risk/reward).
3. *Strike:* ball is kicked with velocity from aim+power (+ small vertical component scaled by power, + spin from aim offset). Physics resolves the outcome.

**Keeper AI (pure logic):** picks a dive zone (3×2 grid: left/centre/right × low/high) with weighted randomness; weight shifts toward the player's historical shot distribution (stored per session) and scales with career difficulty. Dive commits at strike moment — no reaction cheating.

**Outcome detection:** goal (ball fully crosses line inside frame), save (keeper collider contact), post/bar (frame collider contact — ball rebounds live until settled), miss (outside frame). Score reporting: `ctx.reportScore(careerRating)` after each match so the shell best-score = best career rating reached.

**Career layer (pure logic):** persistent state `{ rating: number (0–100, start 50), matchesPlayed, wins, goalsScored, streak }`. Match win: +rating (more for beating higher difficulty); loss: small −rating. Difficulty (keeper skill) derives from rating. Saved via `ctx.storage` under key `career` — single slot, versioned by the platform envelope. Loading absent/undefined state → fresh career.

**Visuals (procedural, all Three.js primitives):** green pitch plane with white line markings (thin box/plane geometries, not textures), goal frame (white cylinders), low-poly ball (icosahedron, white/black material groups or flat white), blocky player + keeper (box torso/limbs, sphere head — think Minecraft-proportioned). Kits = material colours passed as parameters (player: home colours; keeper: distinct). Lighting: one hemisphere + one directional with soft shadow. Sky: gradient background colour. Subtle keeper dive animation via rigid-body-less tweening of the keeper group's transform (visual), synced to the collider (physics).

## 4. Architecture within the game folder

```
src/games/striker/
├── manifest.ts            # static data only
├── index.ts               # factory: wires ctx, scenes, loop, input; owns destroy()
├── logic/                 # PURE — no three, no rapier, no DOM
│   ├── constants.ts       # ALL tuning constants (§4.3c) — single source of truth
│   ├── shot.ts            # aim/power/strike state machine, power→velocity mapping
│   ├── keeper.ts          # dive selection AI
│   ├── match.ts           # best-of-5 shootout rules, sudden death, outcome fold
│   └── career.ts          # career state, progression tick, difficulty curve, (de)serialization
├── scenes.ts              # menu/training/match/results state machine (logic-ish; DOM for UI overlays is OK here or in ui.ts)
├── ui.ts                  # DOM overlays: menu buttons, power meter bar, scoreline HUD
├── render/
│   ├── world.ts           # scene graph construction: pitch, goal, figures, lights, camera
│   ├── models.ts          # procedural model builders (buildPlayer(kit), buildGoal(), …)
│   └── renderer.ts        # WebGLRenderer setup, resize, render(state), full disposal
└── physics.ts             # rapier world: init, ball body, colliders, step(delta), contact→outcome events, free()
```

Rules of thumb: `logic/` is fully unit-tested; `physics.ts` and `render/` are thin adapters; `index.ts` is the only file that knows about all of them.

### 4.1 Determinism boundary
All randomness (keeper dive, accuracy error) goes through an injectable `rng: () => number` parameter defaulting to `Math.random` — tests pass a seeded stub. No `Math.random` calls outside `logic/`.

### 4.2 Fixed physics step
Step rapier at a fixed 1/60 s with an accumulator fed by the loop's `deltaMs`; render interpolation not required (slice-level polish). Ball at rest detection: linear velocity < 0.05 m/s for 30 consecutive steps → outcome `settled`.

### 4.3 Rapier init (known sharp edge)
Use `@dimforge/rapier3d-compat`: `import RAPIER from '@dimforge/rapier3d-compat'; await RAPIER.init();` inside the async factory, ONCE per mount. Keep the `RAPIER.World` instance in `physics.ts`; `free()` it in destroy. Do not use the non-compat package (needs bundler WASM config we are not adding).

### 4.3b Rapier collider/event recipe (use exactly this shape)
- **World:** `new RAPIER.World({ x: 0, y: -9.81, z: 0 })`.
- **Ball:** dynamic rigid body + `ColliderDesc.ball(BALL_RADIUS)`, restitution 0.65, friction 0.4, mass via density default; enable CCD (`setCcdEnabled(true)`) — the ball is fast and thin colliders will tunnel otherwise. **The ball collider MUST set `.setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)`** — rapier emits no collision events unless at least one collider in a pair opts in; without this the event queue is silent and every outcome resolves as a miss. Also set `.setLinearDamping(0.4)` and `.setAngularDamping(0.8)` on the ball body — rapier simulates no rolling resistance, so undamped rebounds roll forever and never settle. (Recipe gaps found at M3 playtest, recorded here.)
- **Ground:** fixed body, `ColliderDesc.cuboid(halfPitchX, 0.1, halfPitchZ)` at y = −0.1 (top surface at y = 0).
- **Posts/crossbar:** fixed bodies, `ColliderDesc.cylinder(...)` matching the visual frame; restitution 0.7 (lively rebounds).
- **Keeper:** kinematic position-based body + cuboid collider sized to the blocky model; each physics step, `setNextKinematicTranslation(...)` along the dive tween path so physics and visuals agree.
- **Goal-line trigger:** fixed collider `ColliderDesc.cuboid(GOAL_WIDTH/2, GOAL_HEIGHT/2, 0.3)` centred at z = −(PENALTY_DISTANCE + 0.45) (fully behind the line — only a completely-crossed ball triggers), `.setSensor(true)`. CCD does not reliably wake sensors for fast bodies, hence the thickness; `stepPhysics` additionally keeps a positional goal check as a fallback. (Amended at M3 playtest — supersedes the original 0.05 half-depth.)
- **Events:** create ONE `new RAPIER.EventQueue(true)`; step with `world.step(eventQueue)`; drain `eventQueue.drainCollisionEvents((h1, h2, started) => ...)` each step. Sensor+ball started-contact ⇒ GOAL. Keeper+ball contact before goal ⇒ SAVE. Post/bar contact ⇒ mark `hitWoodwork` and keep simulating until goal/settled. Ball settled (see §4.2) without goal ⇒ SAVE-rebound or MISS depending on whether keeper had touched it. Map collider handles to entities via a `Map<number, 'ball'|'keeper'|'goal-sensor'|'frame'|'ground'>` built at setup.

### 4.3c Tuning constants (single source: `logic/constants.ts` — import everywhere, tests included)
| Constant | Value |
|---|---|
| GOAL_WIDTH / GOAL_HEIGHT | 7.32 / 2.44 (m, real spec) |
| POST_RADIUS | 0.06 |
| PENALTY_DISTANCE | 11 (ball at origin, goal-line at z = −11) |
| PITCH_HALF_X / PITCH_HALF_Z | 20 / 15 (visual plane may be larger) |
| BALL_RADIUS | 0.11 |
| GRAVITY_Y | −9.81 |
| SHOT_SPEED_MIN / MAX | 8 / 28 (m/s, linear in power 0–100) |
| SHOT_LOFT_FACTOR | vertical velocity = power/100 × 6 m/s + aimHeight × 4 |
| HIGH_POWER_ERROR | power > 85 ⇒ aim error up to ±0.5 m, linear from 0 at 85 to max at 100 |
| POWER_METER_PERIOD_MS | 1200 (full 0→100→0 cycle) |
| AIM_RETICLE_SPEED | 3.2 m/s across goal mouth, eased at edges |
| KEEPER_DIVE_TIME_MS | 450 (commit → full extension) |
| KEEPER_REACH | low zones 2.0 m from centre, high zones 1.7 m |
| SETTLE_SPEED / SETTLE_STEPS | 0.05 m/s / 30 steps |
| RATING_START / MIN / MAX | 50 / 1 / 99 |
| RATING_WIN | +3 + floor(difficulty/2) · RATING_LOSS −2 |
| DIFFICULTY | floor(rating/10), 0–9 → keeper correct-zone weight 30% + difficulty × 5% |
| CAMERA | position (0, 2.2, 4.5) behind ball looking at goal centre (0, 1.2, −11), FOV 55° |

These are starting values, expected to be tuned at M3/M4 playtest checkpoints — tune by editing `constants.ts` only.

### 4.4 destroy() checklist (all mandatory, in this order)
1. `loop.stop()`
2. `input.dispose()` + unsubscribe any `audio.onMuteChange`
3. Traverse the Three scene: `geometry.dispose()`, `material.dispose()` (handle material arrays), any `texture.dispose()`
4. `renderer.dispose()` then `renderer.forceContextLoss()`
5. `world.free()` (rapier)
6. Remove all DOM children the game appended (canvas + UI overlays)

`pause()` = `loop.stop()` (state freezes, meter stops). `resume()` = `loop.start()`. `resize(w, h)` = update renderer size + camera aspect.

## 5. Milestones — STOP at each checkpoint

**M1 — Manifest + logic core.** ✅ **Done 2026-07-07, approved at review.** 48 striker tests green (180 total). Review fixes applied: match rules reworked per amended §3 (no sudden death, `stops` field), `moveAim` deltaMs→seconds unit fix, keeper dive y-convention corrected (absolute height: low 0.5 / high 1.9) and documented. Original scope: Rewrite `manifest.ts` per §3. Implement `logic/` complete with unit tests in `tests/striker/` (shot state machine incl. power curve + high-power error; keeper distribution incl. history weighting with seeded rng; match rules incl. early-decision cutoff (goals ≥ 3 or non-goals ≥ 3 ends it; no sudden death — see §3); career tick incl. rating clamps and fresh-career-on-undefined). Template's placeholder logic/renderer files deleted (list deletions for J first — CLAUDE.md rule). Target ≥ 25 focused tests.
*CHECKPOINT M1: `npm run check` green. Commit `striker: manifest + pure logic core (M1)`.*

**M2 — 3D world renders.** ✅ **Done 2026-07-07, approved at review** (commit `2dbf56f`). Review fixes: crossbar collider quaternion corrected (90° about z), `PhysicsInstance` derived via `Awaited<ReturnType<...>>` (no casts), `RAPIER.init()` moved behind the DI boundary into `createPhysicsWorld()`, camera aspect from container dimensions. Note: the ball spawns at rest on the pitch, so a static scene at mount is correct behavior. Original scope: `render/` + `physics.ts` + minimal `index.ts` **built with the M5 dependency-injection shape from day one** (`createStrikerGame(ctx, deps)`; real `createRenderer`/`createPhysics` as defaults): game mounts, shows pitch/goal/player/keeper/ball from behind-player camera, ball drops and rolls under physics, resize works, destroy runs the full §4.4 checklist. No gameplay yet. Carried over from M1 review: move the hardcoded keeper dive heights (0.5 / 1.9 in `keeper.ts`) into `logic/constants.ts` as `KEEPER_DIVE_Y_LOW` / `KEEPER_DIVE_Y_HIGH` and import them (M2 needs them for the dive tween anyway); delete the now-unused `KEEPER_REACH_HIGH` constant.
*CHECKPOINT M2: check green + J plays it via `npm run dev` — verifying: world renders from the behind-player camera, ball drops/rolls believably, resize doesn't distort, and exit-to-catalogue → re-enter works cleanly (exercises `destroy()`). Commit `striker: procedural 3D world + physics (M2)`.*

**M3 — Playable penalty.** ✅ **Done 2026-07-07, approved after playtest** (flow commit `4743202` + tilt-fix commit). Playtest findings fixed and folded into the recipe (§4.3b): ball collider needs `ActiveEvents.COLLISION_EVENTS`; goal sensor thickened + positional goal fallback; ball reset must zero angvel and forces/torques; ball has linear damping 0.4 / angular damping 0.8 (rapier has no rolling resistance — undamped rebounds never settle); `SHOT_TIMEOUT_STEPS = 360` guarantees outcome resolution (woodwork → 'post', else 'miss') so no shot can soft-lock; keeper fully reset (position/rotation/dive state) in `startNewShotFlow()`. **Keeper tilt convention — ⚠️ RETIRED, no longer true of the code (superseded 2026-07-13 at Phase 8a M2c; note added 2026-07-14).** It read, and was correct at the time: *"(do not 'fix'): camera looks down −z, so POSITIVE `keeper.rotation.z` tips the head toward −x — left dives use `+progress * 1.2`, right dives `−progress * 1.2`; this makes the hands lead the dive."* The procedural tilt was removed when the keeper gained real skeletal animation: body attitude now comes from the DiveL/DiveR clips (`src/games/striker/index.ts:629-630` carries the retirement comment), and the last two defensive `keeper.rotation.set(0, 0, 0)` resets were deleted in the post-8a hardening M2 dead-code sweep. **There is no `keeper.rotation` write left in the dive path — do not reinstate one.** Kept here because the sign convention still explains why the *clips* are oriented as they are. Original scope: Shot mechanic wired (aim reticle, oscillating power meter UI, strike), keeper dives, outcome detection (goal/save/post/miss) with rebound handling, training scene loop complete.
*CHECKPOINT M3: check green + J playtest. Commit `striker: playable penalty + keeper (M3)`.*

**M4 — Match + career + save.** Scene state machine complete (menu/training/match/results), 5-penalty match vs AI (rules per §3 as amended), career tick applied and persisted, `reportScore` wired, Escape → in-game back-to-menu, menu → `requestExit()` to catalogue.
*CHECKPOINT M4: check green + J plays a full match; save survives exit/re-enter. Commit `striker: match, career, persistence (M4)`.*

**M5 — Lifecycle hardening + polish pass.** jsdom has NO WebGL, so do NOT try to construct a real `WebGLRenderer` or a real rapier world in tests. Instead, structure `index.ts` for dependency injection from the start (M2): the factory internally delegates to `createStrikerGame(ctx, deps)` where `deps = { createRenderer, createPhysics }` defaults to the real implementations; export `createStrikerGame` for tests only. In `tests/striker/lifecycle.test.ts`, pass fakes and assert, after `destroy()`:
1. fake renderer's `dispose()` and `forceContextLoss()` each called exactly once;
2. every geometry/material the world-builder registered was disposed — have `render/world.ts` register disposables in a returned array, and assert `disposables.every(d => d.disposed)` via fakes;
3. fake physics `free()` called exactly once;
4. no listeners leak: spy `window.addEventListener`/`removeEventListener` (or assert via binder-fake) — every add matched by the AbortController dispose;
5. RAF cancelled: reuse the `createLoop` stub pattern from `tests/lifecycle.test.ts` (`vi.stubGlobal('requestAnimationFrame', ...)`).
Pure-logic modules stay tested with real code — fakes are ONLY for renderer/physics adapters. Also in M5: keeper dive tween polish, optional ball squash on kick, verify `audio.muted` respected if any sound was added (silence is acceptable for the slice), and confirm pause/resume behaves mid-power-meter (meter freezes, no state corruption).
*CHECKPOINT M5 (= phase gate): `npm run check` green; J regression-plays all five games; `git diff` outside `src/games/striker/`, `tests/striker/`, and the two package files is empty. Commit `striker: lifecycle hardening (M5)`.*

## 6. Definition of done (mirror of PLAN.md Phase 6 + docs/adding-a-game.md DoD)

Slice playable start-to-finish · saves persist across remounts · lifecycle + disposal tests green · `npm run check` green · manifest valid, id == folder · logic/render split holds (lint + review) · playable at extreme viewport sizes · zero console errors/warnings during play · no shell/platform diffs · asset budget trivially met (no assets).

## 7. If you get stuck

Report the blocker to J with (a) what you tried, (b) the exact error, (c) your proposed fix — then wait. Do not work around a blocker by touching files outside the allowed set, weakening a test, or adding a dependency.

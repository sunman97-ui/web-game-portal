# Web Game Portal — Implementation Plan

**Date:** 2026-07-06
**Status:** Approved 2026-07-06 · Phases 0–6 complete 2026-07-08 · contract frozen (contract-v1) · Phases 6–10 added 2026-07-07 · repo published to GitHub (private) + branch workflow adopted 2026-07-08 (§4) · Phase 7 complete (skip recorded) 2026-07-08 · Phase 8a added 2026-07-08 · Phase 8a complete 2026-07-13 (see docs/striker-visuals-plan.md) · Phase 8b complete 2026-07-13 (docs/striker-audio-plan.md) · post-8a hardening complete 2026-07-14 (docs/post-8a-hardening-plan.md) · phases renumbered 2026-07-15 (career game → Phase 10, Deploy → Phase 11) · Phase 9 (aesthetics & branding) complete 2026-07-15 (docs/phase-9-aesthetics-plan.md; header previously said "in flight" — corrected 2026-07-16) · Pac-Man game added 2026-07-16 (contract-v1, zero shell changes)
**Repo:** `C:\dev\web-game-portal` — standalone Git repo (split out of Cowork_Area); this file lives at its root as `PLAN.md` and is the source of truth
**Decisions locked:** Vite + TypeScript (no UI framework) · engine-agnostic game contract · static hosting, no backend · v1 = shell + 4 games

---

## 1. Concept

A modern Miniclip-style portal: a catalogue page of game tiles, click one, the game loads and runs in-page. The core design goal is that **adding a game touches zero shell code** — you drop a folder into `src/games/`, it implements the contract, and it appears in the catalogue automatically.

## 2. Architecture

### 2.1 The modularity mechanism

Modularity rests on three things:

1. **A TypeScript contract** (`GameManifest`, `GameFactory`, `GameInstance`) that every game must implement. The compiler enforces it — a game that doesn't satisfy the contract doesn't build.
2. **Auto-discovery** via Vite's `import.meta.glob`. The shell globs `src/games/*/manifest.ts` eagerly (tiny files → catalogue data) and `src/games/*/index.ts` lazily (each game becomes its own code-split chunk, downloaded only when played).
3. **A hard boundary rule:** the shell never imports from inside a game folder except `manifest.ts`/`index.ts`; games never import from the shell except `src/platform/` (the public API); games never import from each other. Enforcement is split, and the split matters (corrected 2026-07-14 — the original claim of blanket ESLint enforcement was wrong): ESLint `import/no-restricted-paths` covers every zone that names a directory pair — shell↛games, main↛games, platform↛games, platform↛shell, games↛shell, games↛main (`eslint.config.js:26-62`). The **game→game** ban is not expressible as an ESLint zone (games are siblings under one directory — noted since Phase 1) and is enforced instead by a unit test that greps every game's source for imports crossing into another game folder (`tests/registry.test.ts:80`, "cross-game import boundary"). Both are hard gates: `npm run check` runs lint and tests together.

### 2.2 Repository layout

Standalone repo at `C:\dev\web-game-portal` with its own `.gitignore` (`node_modules/`, `dist/`) and `CLAUDE.md`.

Refreshed 2026-07-14 against the real tree (it had drifted: it still showed three games, one doc, and no CI).

```text
web-game-portal/
├── index.html
├── package.json
├── vite.config.ts
├── tsconfig.json
├── eslint.config.js
├── .prettierrc.json
├── .gitignore
├── .gitattributes
├── .nvmrc                       # pin Node major for reproducibility
├── .editorconfig
├── .github/                     # CI: typecheck + lint + test + build on push
├── CLAUDE.md                    # project rules for Claude sessions
├── PLAN.md                      # this file — source of truth
├── README.md
├── docs/
│   ├── adding-a-game.md         # the contributor guide — kept honest by Phase 3
│   ├── phase-7-assessment.md    # the extraction SKIP decision
│   ├── striker-plan.md          # Phase 6 (the 3D spike)
│   ├── striker-visuals-plan.md  # Phase 8a
│   ├── striker-audio-plan.md    # Phase 8b
│   ├── asset-audit-8a.md
│   ├── post-8a-hardening-plan.md
│   └── templates/
│       └── spec-template.md     # the format every phase/feature guide follows
├── public/                      # favicon, global assets only
├── src/
│   ├── main.ts                  # boot: registry → router → render
│   ├── platform/                # ── the "SDK" games are allowed to import ──
│   │   ├── game-api.ts          # contract types (the heart of the design)
│   │   ├── registry.ts          # glob discovery + manifest validation
│   │   ├── storage.ts           # ScopedStorage (namespaced localStorage)
│   │   ├── audio.ts             # AudioBus (global mute, persisted)
│   │   └── helpers/
│   │       ├── loop.ts          # createLoop(): RAF loop w/ delta + auto-cancel
│   │       ├── input.ts         # AbortController-based listener helper
│   │       └── sound.ts         # createBeeper(): synthesized tones, no assets
│   ├── shell/                   # ── portal UI, games never import this ──
│   │   ├── router.ts            # hash router: #/ and #/play/<id>
│   │   ├── catalogue.ts         # tile grid, search, tag filter
│   │   ├── filter.ts            # pure search/tag filter (unit-tested)
│   │   ├── stage.ts             # game host: mount/pause/destroy lifecycle
│   │   ├── overlay.ts           # pause menu, mute, back, best score
│   │   └── theme.css
│   └── games/                   # each: manifest.ts + index.ts + logic.ts + renderer.ts
│       ├── _template/           # excluded from discovery (glob ignore '_*')
│       ├── snake/
│       ├── breakout/
│       ├── minesweeper/
│       ├── fishing/
│       ├── pac-man/             # classic maze chase (private maze.ts data module)
│       ├── space-invaders/      # formation shooter, destructible bunkers, endless waves
│       └── striker/             # the 3D spike — deeper, all of it private to the folder
│           ├── manifest.ts · index.ts · physics.ts · scenes.ts · ui.ts · audio.ts
│           ├── logic/           # pure: career, match, shot, keeper, constants
│           ├── render/          # three.js: renderer, world, models, stadium, crowd,
│           │                    #   assets, ballTrail, cameraShake
│           └── assets/          # player.glb + LICENSES.md
├── scripts/
│   └── new-game.mjs             # npm run new-game -- --id my-game
└── tests/                       # flat per-game logic tests + tests/striker/ (13 files)
    ├── registry.test.ts         # ids unique, id==folder, manifests valid,
    │                            #   + the cross-game import boundary backstop (§2.1)
    ├── storage.test.ts
    ├── lifecycle.test.ts        # mount→destroy leaves no listeners/RAF
    ├── overlay.test.ts · router.test.ts · catalogue-filter.test.ts · sound.test.ts
    ├── <game>-logic.test.ts     # snake, breakout, minesweeper, fishing, pac-man, space-invaders, template
    └── striker/                 # lifecycle/disposal + logic + render-unit tests
```

### 2.3 The game contract (`src/platform/game-api.ts`)

```ts
export interface GameManifest {
  id: string;                // kebab-case, MUST equal folder name (test-enforced)
  title: string;
  description: string;       // one line, shown on tile
  tags: string[];            // e.g. ['arcade', 'puzzle']
  controls: string;          // human-readable, e.g. "Arrows to steer"
  aspectRatio: number;       // shell sizes the stage, e.g. 4/3
  version: string;
}

export interface GameContext {
  container: HTMLElement;    // fresh element per mount; game owns its children
  storage: ScopedStorage;    // keys auto-prefixed "gp:<gameId>:"
  audio: AudioBus;           // respects global mute
  reportScore(score: number): void;  // shell tracks best score per game
  requestExit(): void;       // game asks to return to catalogue
}

export interface GameInstance {
  start(): void;
  pause(): void;             // shell calls on tab blur / pause menu
  resume(): void;
  resize?(width: number, height: number): void;
  destroy(): void;           // MUST cancel RAF + remove all listeners
}

export type GameFactory = (ctx: GameContext) => GameInstance | Promise<GameInstance>;
```

Each game folder exposes exactly two entry files:

```ts
// manifest.ts — static data only, no game code (keeps catalogue load tiny)
export default { id: 'snake', title: 'Snake', ... } satisfies GameManifest;

// index.ts
const createGame: GameFactory = (ctx) => { ... };
export default createGame;
```

Everything else inside a game folder is that game's private business — raw Canvas, DOM, or a bundled engine like Phaser if a future game wants one. The shell cannot tell the difference.

### 2.4 Shell lifecycle rules

- Navigating to `#/play/<id>`: lazy-import the game chunk, create a **fresh** container element, build the `GameContext`, call factory, `start()`.
- `visibilitychange`/window blur → `pause()`; pause overlay resume → `resume()`.
- **While the pause menu is open, no keyboard event reaches the game** (added 2026-07-14, post-8a hardening M1/M4). The overlay's capture-phase listeners swallow key presses **and** key releases (`src/shell/overlay.ts`), so a game cannot act on either while paused — releases matter because breakout and striker both listen for them. Two consequences a game author must know: (a) a key held down at the moment of pausing never delivers its release, so **a game must clear its held-key state in `pause()`** or it will resume still "holding" that key (breakout and striker both do); (b) modifier combos (Ctrl/Cmd/Alt) are still hidden from the game but are *not* cancelled, so the browser's own shortcuts — Ctrl+R, F5 — keep working while paused.
- Navigating away → `destroy()`, then discard the container element entirely (belt-and-braces against DOM leaks even if a game's `destroy()` is imperfect).
- Hash routing (`#/play/snake`) is deliberate: works on any static host with zero redirect/404 config.

### 2.5 The four v1 games — chosen to stress the contract differently

| Game | Rendering | Input | Loop style |
| --- | --- | --- | --- |
| Snake | Canvas 2D | Keyboard | Fixed-timestep tick |
| Breakout | Canvas 2D | Pointer + keyboard | Continuous RAF w/ delta |
| Minesweeper | Pure DOM/CSS grid | Click + right-click | No loop at all (event-driven) |
| Fishing | Canvas 2D | Keyboard | Continuous RAF w/ delta (reflex state machine) |

If the contract survives all four — especially loop-less, canvas-less Minesweeper — it's genuinely engine-agnostic, not accidentally canvas-shaped. Fishing was added after Phase 4 through `new-game` plus the contract alone, with zero shell changes — real-world proof of the property Phase 6's "done when" targets.

### 2.6 Game internals convention: logic/render split

Each game separates a **pure logic module** (state in → state out; no DOM, no canvas, no timers) from its renderer and input wiring — e.g. `snake/logic.ts` + `snake/renderer.ts`. Pure logic is unit-testable in Vitest with zero mocking; renderers stay thin. This is a convention enforced by the per-game definition-of-done checklist (§5 Phase 3), not by the compiler. It applies equally to Minesweeper, whose "renderer" is DOM manipulation.

## 3. Tooling & quality gates

- TypeScript `strict: true`; contract uses `satisfies` for manifest checking.
- ESLint (flat config) + Prettier; boundary rule per §2.1.
- **Vitest:** registry validation (unique ids, id==folder name, required fields), storage, and a lifecycle test asserting mount→destroy cancels its RAF and listeners (spy on `addEventListener`/`requestAnimationFrame`).
- `npm run new-game -- --id foo` scaffolds from `_template/` and renames — keeps the "add a game" path frictionless and consistent.
- **Storage versioning:** `ScopedStorage` writes every value as an envelope `{ v: 1, data }`. On version mismatch: migrate if trivial, otherwise discard. Stale data must never crash a game. (Trade-off accepted: a discard loses old best scores.)
- **Asset budget:** thumbnails are WebP, ≤ 50 KB, `loading="lazy"` on catalogue tiles. Checked at phase review (no tooling gate in v1).
- **3D asset budget (Phase 6+):** models GLB with Draco/meshopt compression, per-game asset total ≤ 5 MB, loaded only inside the game's lazy chunk. Catalogue payload unaffected. CC0 low-poly sources (Kenney, Quaternius) acceptable for v1 art.
- `.editorconfig` alongside Prettier.
- Scripts: `dev`, `build`, `preview`, `test`, `lint`, `typecheck`, `new-game`, and `check` = typecheck + lint + test in one command — the exact command CI runs, so local and CI cannot disagree.

## 4. Deployment

**Do not deploy before Phase 11 (the final phase).** Deploying — wiring Cloudflare Pages, running `wrangler pages deploy`, standing up GitHub Pages, or producing any live URL — happens only in Phase 11, not even for interim checks. Phases are verified locally (`npm run build` + `preview`).

**Publishing ≠ deploying (amended 2026-07-08, end of Phase 6).** The original rule bundled "push to GitHub" into the deploy ban; its intent was to prevent anything going *live* early. The repo is now published to GitHub as a **private** repository for backup, PR-based review, and CI. This changes nothing about deployment: the repo stays private, and no one — including any coding agent — configures Cloudflare Pages, GitHub Pages, or any hosting against it before Phase 11.

**Branch workflow (from Phase 7 onward):** all work happens on short-lived branches off `main` (named per unit of work, e.g. `phase-7-extraction`), pushed and merged via GitHub PRs using **merge commits** (preserving the per-logical-unit commit history required by `CLAUDE.md`). A branch merges only at an approved checkpoint with CI green; `main` is therefore always the last approved, verified state. Minimal CI (typecheck + lint + test + build on push) is active from publication — pulled forward from Phase 11.

Static `dist/` output. Recommended: push the repo to GitHub and use **Cloudflare Pages git integration** (build `npm run build`, output `dist`) — every push to `main` deploys automatically, and each branch gets a preview URL. Until the repo is on GitHub, `npx wrangler pages deploy dist` covers manual deploys. GitHub Pages is the fallback (hash routing means either works unmodified). Once on GitHub, add a minimal CI workflow (typecheck + lint + test + build on push) so `main` is always green.

## 5. Phases (each ends with a working state + your review)

**Phase 0 — Scaffold.** ✅ **Done 2026-07-06** (commit `8e73268`). `git init`; Vite vanilla-ts scaffold; ESLint/Prettier/Vitest, folder layout, `.gitignore`, `.nvmrc` (Node 22 — confirmed), `CLAUDE.md`; `package-lock.json` committed. `check` + `build` verified green on J's machine.

**Phase 1 — Platform core.** ✅ **Done 2026-07-06** (commits `b7a0d3d`, `44b6e8a`, `294c502`, `86d21ab`). `game-api.ts`, registry + glob discovery, hash router, barebones catalogue + stage (with error boundary), ScopedStorage, AudioBus, loop/input helpers, `_template/` game, working `new-game` scaffolder. Verified via a throwaway `new-game` scaffold (appeared in catalogue, mounted, played, exited cleanly, then deleted); registry/storage/lifecycle tests green. Known TODO: cross-game import ban not expressible as an ESLint zone (noted in `eslint.config.js`).

**Phase 2 — Snake.** ✅ **Done 2026-07-06.** First real consumer of the contract; no contract changes needed. Playable, best score persists, destroy leak-free, logic fully unit-tested. *Done when: playable, best score persists, destroy is leak-free.*

**Phase 3 — Breakout + Minesweeper.** ✅ **Done 2026-07-06.** Breakout + Minesweeper shipped; Minesweeper built via new-game dry-run (~0.4s scaffold); docs/adding-a-game.md written with DoD checklist; contract frozen untouched — no changes needed by any of the three games. Minesweeper is built strictly via the `new-game` scaffold as a timed dry-run of the contributor workflow; `docs/adding-a-game.md` is written from that experience and includes the per-game **definition-of-done checklist**: manifest valid, logic/render split respected, lifecycle test green, playable at extreme viewport sizes, best score persists, zero console errors. *Done when: all three games pass the lifecycle test and the DoD checklist; contract is frozen and tagged `git tag contract-v1`.*

**Phase 4 — Polish.** ✅ **Done 2026-07-06.** Dark arcade theme, live search + tag chips (pure filter module, unit-tested), modal pause menu with focus trap and blur auto-pause, focus management on mount/exit, responsive grid, reduced-motion support. Theme/styling, pause overlay, mute, search/tag filter, responsive layout, basic a11y (keyboard nav on catalogue, focus management on mount/exit). *Done when: presentable on desktop + usable on mobile viewport.*

**Phase 5 — Harden.** ✅ **Done 2026-07-07** (commits `6a94215`, `ce64594`, `deef033`, `3119f96`, `41f38d6`). Fishing folded into the v1 game list and contributor guide; added `router.ts`/`overlay.ts` unit tests (132 tests, 12 files, all green); added favicon, meta description/theme-color, and `robots.txt` for Lighthouse; wrote `README.md`. Verified on J's machine: `npm run check` + `build` green, all four games manually played through via `npm run dev`, Lighthouse (mobile) clean — Performance 99, Accessibility 100, Best Practices 100, SEO 100. No deploying in this phase — see Phase 6. *Done when: everything is verified locally (`npm run check` + `build` + `preview`), docs finalized, nothing pushed to a live host yet.*

**Phase 6 — Advanced game: "Striker" vertical slice (spike).** ✅ **Done 2026-07-08.** A Jumpers-for-Goalposts-style 3D football career game, built as a self-contained spike: Three.js + rapier (Rust→WASM) + GLTF pipeline live entirely inside `src/games/striker/` (root `package.json` deps are fine — code-splitting keeps them out of every other chunk). Contract-v1 untouched; no shell or platform changes permitted this phase. Scope is a vertical slice: one 3D training mini-game + one match segment + a career progression tick persisted via ScopedStorage. Kits via texture swaps on shared player models; low-poly CC0 assets. Logic/render split enforced: match/career simulation as pure TS modules (Vitest, no mocking); Three.js confined to the renderer. `destroy()` must dispose all GL resources (geometries, materials, textures, renderer) and the physics world — extend the lifecycle test to assert WebGL context release. *Done when: slice playable start-to-finish, saves persist, lifecycle + disposal tests green, `npm run check` green, `git diff` outside `src/games/striker/` is empty, asset budget (§3) met.*

**Phase 7 — Platform v2 extraction (conditional).** ✅ **Done 2026-07-08 — decision: SKIP extraction** (assessment: `docs/phase-7-assessment.md`). No code met the second-consumer criterion; no contract-v2; contract-v1 remains sole and frozen. Proven patterns (DI seam, disposal checklist, constants module) promoted to `docs/adding-a-game.md`. Revisit trigger: re-run the assessment when a second 3D/engine game is greenlit. Original scope: Review the spike: promote only *proven-reusable* pieces (candidates: GLTF asset loader, scene/state-machine helper, save-slot storage v2) into an additive `src/platform/` extension with `apiVersion` on the manifest. v1 games and contract-v1 remain byte-identical; shell hosts both versions. **Skipping this phase is a valid outcome** — if nothing warrants extraction, record that decision here and move on. *Done when: either contract-v2 tagged with the v1 suite untouched and green, or a documented decision to skip.*

**Phase 8a — Striker visual upgrade.** Added 2026-07-08. ✅ **Done 2026-07-13** — executed per `docs/striker-visuals-plan.md`, M0–M5 passed; asset total 97.7 KiB + ~1 MB gzip chunk vs 5 MB budget; two recorded exceptions (deferred-launch timing, value-identical physics constants). Post-8a hardening branch queued per `docs/post-8a-hardening-plan.md`. Replace the procedural primitives with real 3D art while keeping gameplay byte-identical: rigged CC0 characters (Quaternius) with skeletal animation clips (M0 audit outcome, corrected 2026-07-12: clips are Quaternius CC0 pack derivatives, J-authored originals (DiveL/DiveR), and one Mixamo-retargeted clip (Idle) — see `src/games/striker/assets/LICENSES.md`; the goalkeeper dives were ultimately J-authored rather than retargeted), GLB pipeline (meshopt + GLTFLoader) private to `src/games/striker/assets/`, stadium environment, `InstancedMesh` crowd with goal reactions, and juice (ball trail, net ripple, camera shake with reduced-motion respect). Physics and logic are frozen this phase — visuals attach to the existing tweens/colliders. Executed per `docs/striker-visuals-plan.md` (milestones M0–M5, per-milestone checkpoints) on branch `phase-8a-visuals`. Asset licensing recorded in `assets/LICENSES.md`; Mixamo assets are not CC0. *Done when: all five games regression-pass, gameplay diffs empty outside the visual layer, lifecycle/disposal tests green with new asset fakes, asset budget ≤ 5 MB (§3), catalogue Lighthouse unaffected, PR merged with CI green.*

**Phase 8b — Striker audio.** Added 2026-07-13. ✅ **Done 2026-07-13** — executed per `docs/striker-audio-plan.md`, M0–M3 passed; 354-line audio module (§0 budget exception approved — see plan §5), zero new deps, 252 tests green (post-M3 review fixes: goal sound decoupled from animation state, radio start-race closed, forbidden header removed — see plan §5). Procedural Web Audio API synthesis for six SFX (whistle, kick, goal, save, miss, woodwork) plus live radio streaming via the free Radio Browser API (`HTMLAudioElement`, no CORS routing). **Where the radio actually plays (corrected 2026-07-14 — this entry and the audio plan both said "radio on menu/match", which was never what shipped):** it starts on the *click* of Training or Match (`striker/index.ts:551,558`) and stops on return to the striker menu (`:506`) — so it does **not** play while the striker menu is on screen. The post-8a M1 pause fix depends on that being true (it gates radio stop/start on `currentScene.type !== 'menu'`), so changing it means revisiting that gate. DI pattern (`CreateAudio`) matches existing `CreateRenderer`/`CreatePhysics`/`LoadModel`; audio module owns its own `AudioBus` mute subscription (placeholder in `index.ts` removed). `destroy()` checklist extended: audio disposal at step 2.5 (after input, before models). Lifecycle tests updated with audio fake. Scope: `src/games/striker/audio.ts`, `src/games/striker/index.ts`, `src/games/striker/logic/constants.ts`, `tests/striker/audio.test.ts`, `tests/striker/lifecycle.test.ts`. *Done when: SFX on kick/save/miss/goal/woodwork, whistle on new shot, radio on menu/match, radio respects global mute, all sounds stop on destroy, `npm run check` green, `git diff` outside `src/games/striker/` and `tests/striker/` empty, manual playtest confirmed.*

**Post-8a hardening.** Added 2026-07-12, ✅ **Done 2026-07-14** — executed per `docs/post-8a-hardening-plan.md`, M0–M5 passed on branch `post-8a-hardening`. Not a phase: a correctness pass over the whole `src/` tree from a three-agent audit, run between 8b and Phase 9. Pause now blocks all keyboard input, presses and releases alike (the shell overlay's capture handler swallowed only Escape/Tab, so keys leaked into the running game; releases leaked until M4) and no longer cancels the browser's own shortcuts; `loop.ts` no longer leaves a dead RAF chain reporting alive after a throwing frame; `stage.ts` debounces window resize; striker guards OS key-repeat on the power press, `Number.isFinite()`-guards career counter deserialization, and clears its held-aim key on `pause()`; breakout's ball speed is capped below the tunnelling threshold; the `_template` bounce no longer flips direction every tick in a degenerate box. M5 was a documentation-accuracy sweep of every `.md` against the code (this file, `CLAUDE.md`, all of `docs/`) — see that doc's §5. 267 tests green; contract-v1 and striker physics byte-identical; chunk size unchanged. *Done when: per that doc's §6 — all M-gates passed, all five games regression-played with pause verified, PR merged with CI green.*

**Phase 9 — Aesthetics & branding.** ✅ **Done 2026-07-15** — executed per `docs/phase-9-aesthetics-plan.md`, M0–M6 passed. Identity: **"Play Base"** — violet `#7c5cff` / lime `#c6ff3d` on dark `#0b0c14`, Sora (display) / Inter (body), a minimal geometric star-motif logo, quiet procedural catalogue tiles — applied across the header, hero, catalogue, overlay/stage chrome, favicon, `<title>`/`theme-color`, and README. Fonts self-hosted (100 KB payload, zero font-CDN calls). Bespoke star cursor shipped (CSS-only); a CSS-only animated homepage background was built at M4 but reverted after a stacking-context bug (`z-index`/`isolation`) didn't resolve on retry — J chose to drop it rather than keep debugging (revisit trigger recorded in the plan's §5). Lighthouse (mobile): **Perf 97, A11y 100**. 267 tests green; frozen systems (`src/games/**`, `src/platform/**`, routing/registry/filter logic) byte-identical to pre-phase `main`. Step 1: design exploration — 2–3 portal identity options (name, logo, palette, typography, tile art direction) presented for J's selection. Step 2: implement the chosen identity across catalogue, overlay, stage chrome, favicon, README. *Done when: consistent identity applied, Lighthouse scores hold (Perf ≥ 95, A11y 100), all gates green.*

**Pac-Man.** Added ✅ **Done 2026-07-16.** Not a phase: a sixth game added through the `new-game` scaffold and contract-v1 alone — zero shell/platform changes, re-proving the §2.5 modularity property post-freeze. Classic 28×31 maze as a private data module (240 dots + 4 pellets, tunnel, pen; layout invariants test-enforced incl. flood-fill reachability); pure tile-based logic at fixed 60 Hz ticks with core-authentic ghost AI (per-ghost chase targets, scatter/chase waves with forced reversal, frightened mode with 200→1600 chain, timed pen release, eyes return/revival, tunnel slowdown); endless level ramp (speed up, fright time down); beeper SFX. A first Pac-Man attempt was reviewed, found structurally broken (malformed maze, mutable "pure" logic, no ghost AI), and discarded in favour of this rebuild — the review drove the design (tile-based movement, maze-invariant tests, dots preserved across life loss). *Done when: `npm run check` green + manual DoD playthrough — verified on J's machine 2026-07-16.*

**Space Invaders.** Added ✅ **Done 2026-07-17.** Not a phase: a seventh game added through the `new-game` scaffold and contract-v1 alone — zero shell/platform changes, re-proving the §2.5 modularity property post-freeze. Continuous RAF + delta loop (Breakout's world-coordinate convention, `WORLD_W × WORLD_H` at a portrait-ish 0.8 aspect); pure logic module covers formation stepping (discrete steps with wall-reversal drop, speeding up as aliens die and across waves), destructible bunkers (per-block AABB erosion from both player and enemy fire), single-shot player fire, timed enemy fire and mystery-UFO spawns (both via injectable `Rng`), an instant-loss invasion line independent of remaining lives, endless escalating waves with bunker damage persisted across a wave clear, and idempotent extra-life grants at score thresholds. Continuous motion (bullets, UFO) is chunked into small substeps to keep collisions tunnel-proof through the bunkers' 4px blocks. Wave difficulty escalates via two capped levers — later waves start their formation closer to the invasion line and marching faster — while enemy fire rate and UFO frequency stay constant per wave. Balance pass (2026-07-17): the formation's horizontal sweep was too narrow (only 4 steps before a wall-bounce), so it dropped toward the invasion line far faster than intended once aliens started dying; widened to ~12 steps per bounce by tightening `ENEMY_GAP_X` (8→3) and `FORMATION_STEP_X` (6→4). *Done when: `npm run check` green + manual DoD playthrough — verified on J's machine 2026-07-17.*

**Phase 10 — Full career game (optional).** Expand the slice into a compact career sim: seasons, stats, progression arc, end state. Scope capped in writing at phase start; game-feel/animation polish included here, not deferred. *Done when: complete career loop playable, all gates green.*

**Phase 11 — Deploy.** The only phase where deployment happens. Scope reduced 2026-07-08: the GitHub push and CI workflow moved to end of Phase 6 (§4). Remaining: wire up Cloudflare Pages against the repo (or `wrangler pages deploy dist` / GitHub Pages fallback) per §4, and decide repo visibility. The visibility decision must account for the Mixamo-derived clip embedded in `player.glb` (embedded game use is licensed; public redistribution of the raw asset is not clearly so — see `src/games/striker/assets/LICENSES.md`). *Done when: live URL, and adding a game requires touching only `src/games/`.*

## 6. Explicitly out of scope for v1 (architecture allows later)

Global leaderboards (needs backend + anti-cheat), accounts/saved progress, multiplayer, touch-first control schemes for the keyboard games. (Per-game asset pipelines moved into scope via Phase 6.)

## 7. Risks & mitigations

- **Contract churn after games exist** → contract is explicitly fluid through Phase 2, frozen end of Phase 3; three deliberately-different games are the stress test.
- **Games leaking memory/listeners into the shell** → `destroy()` contract + fresh container per mount + lifecycle unit test.
- **Scope creep per game** → each v1 game is capped at "small classic, one sitting to play"; polish lives in Phase 4, not per-game.
- **Big-bang commits / phase drift** → commit per logical unit, at minimum per phase; a phase is only "done" when build + lint + test are green and committed.
- **A broken game taking down the portal** → the stage wraps mount/start in an error boundary: on throw, show an error panel + back button; catalogue and other games unaffected.
- **WebGL/GPU resource leaks** → disposal contract in Phase 6 + lifecycle test extended to assert context release; fresh container per mount remains the backstop.
- **3D content scope creep (the 80% problem)** → Phase 6 is a strictly-capped vertical slice; full career sim is quarantined in optional Phase 10 with its own written scope cap.

## 8. Assumptions verified while planning

`import.meta.glob` with an ignore pattern (`['../games/*/manifest.ts', '!**/_*/**']`) is standard Vite and code-splits lazy entries per game — verified against Vite's glob-import behavior. Hash routing requires no host config — verified logic (no server round-trip on hash change). `satisfies` needs TS ≥ 4.9 — current Vite templates ship TS 5.x. Node is installed per your environment. One inference to flag: I've assumed no requirement for offline/PWA support — say so if you want it, it slots into Phase 4 cheaply.

# Striker Visual Upgrade — Implementation Guide (Phase 8a)

**Audience:** the implementing agent. Follow exactly; where this doc and your judgement conflict, this doc wins — if it seems wrong, STOP and flag to J.
**Prerequisites reading:** `PLAN.md` (§2, §3, §4 branch workflow, Phase 8a), `docs/striker-plan.md` (M-note history + §4.3b sharp edges), `docs/adding-a-game.md` ("Games with engines" section). The conventions there (DI seam, disposal checklist, constants module, checkpoint protocol) all still bind.

## 0. Hard constraints

1. Never commit to `main`.
2. Touch only `src/games/striker/`, `tests/striker/`, and `src/games/striker/assets/` (new). Allowed exceptions: `package.json`/`package-lock.json` if a loader dep is needed (see §2), and `docs/` files named at checkpoints.
3. **Physics is frozen.** This phase changes the visual layer only. `physics.ts`, `logic/`, scene flow, and all gameplay behavior stay byte-identical unless a checkpoint explicitly approves otherwise. The keeper's collider keeps moving exactly as today; visuals attach to it, not vice versa.
4. Contract-v1 untouched; no shell/platform changes; boundary ESLint rule unweakened.
5. **Asset budget (PLAN.md §3): ≤ 5 MB total compressed** for the game's lazy chunk + assets. Verify at every checkpoint with `npm run build` and report the striker chunk + asset sizes.
6. **destroy() extends, never shrinks.** New disposables this phase: `SkinnedMesh` geometry/material/skeleton textures, `AnimationMixer` (call `mixer.stopAllAction()` + `mixer.uncacheRoot(root)`), loaded GLTF textures, and the crowd `InstancedMesh`. Extend the DI-faked lifecycle test for each.
7. J performs all asset downloads/exports (agents must not fetch binaries). When you need an asset, STOP and give J exact instructions (what, from where, export settings, target path).
8. Every keeper/player animation change must respect the tilt/lead conventions and physics sync recorded in `docs/striker-plan.md` M3 done-note.

## 1. Asset pipeline (fixed decisions)

- **Format:** `.glb` only, placed under `src/games/striker/assets/` (import via Vite `?url`). Compress with **meshopt** (`gltfpack -i in.glb -o out.glb -cc`); loader uses `GLTFLoader` + `MeshoptDecoder` from three's examples (`three/examples/jsm/...` — already available via the `three` package; expect NO new npm deps; if one proves unavoidable, STOP and justify).
- **Loader module:** new `render/assets.ts`, private to striker: `loadModel(url): Promise<{ scene, animations }>`, caches per-mount, registers all textures/geometries/materials/skeletons into the existing disposables system. This module is the future platform-extraction candidate (see `docs/phase-7-assessment.md`) — keep it free of Striker-specific logic.
- **Characters:** Quaternius CC0 rigged humanoids (Ultimate Animated Character Pack) as the base. Sport clips (run-up, kick, keeper dive L/R, idle, celebrate): source from Mixamo if available (M0 audit decides), retargeted in Blender onto the Quaternius rig, exported as one GLB per character with named clips.
- **Blender export recipe (give to J verbatim when needed):** File → Export → glTF 2.0 · format glTF Binary · include Animations + Skinning · +Y up · Apply Modifiers · compression off (gltfpack does it after).
- **Licensing:** create `src/games/striker/assets/LICENSES.md` listing every asset: source URL, license (CC0 / Mixamo terms), date. Mixamo assets are free for embedded game use but MUST NOT be listed as CC0 and must not be redistributed standalone. This file is mandatory before any asset commit.

## 2. Milestones — STOP at each checkpoint (protocol per striker-plan §5/§7)

**M0 — Asset audit (no code).** Deliverable: `docs/asset-audit-8a.md` table — for each needed item (player model, keeper model, run/kick/dive/idle/celebrate clips, stadium props, pitch/sky textures): candidate source, license, format, est. size, gap. The ONLY real unknown is the goalkeeper dive clip; resolve it here (Mixamo search terms: "goalkeeper", "soccer", "dive", "save"; fallback options in priority order: retarget generic jump/fall clip · J authors one clip in Blender on the CC0 rig · keep procedural dive for keeper only). J executes the downloads per your instructions.
✅ *Checkpoint M0 passed: audit doc reviewed; assets acquired into `assets/` (`player.glb`); LICENSES.md complete. Both the Keeper and Player will use the player.glb for now.*

**M1 — Pipeline spike.** `render/assets.ts` + meshopt decode wired; ONE animated character loads, plays an idle clip via `AnimationMixer` (`mixer.update(deltaMs/1000)` inside the existing loop — do not add a second RAF); character renders alongside (not replacing) the blocky figures; destroy() fully releases it (extend lifecycle test with a fake loader — same DI pattern: `deps.loadModel`). Budget report.
✅ *Checkpoint M1 passed: check green; budget ~1.2 MB compressed (player.glb 219 kB, chunk ~1,007 kB gzipped); character at (-5, 0, -5) playing Idle via AnimationMixer in existing loop.*

**M2 — Player + keeper replaced.** Swap blocky figures for rigged characters, kit colours via material params as before. Clip wiring: player idle→run-up→kick synced to the shot state machine (kick contact frame = strike moment); keeper idle→dive-L/R/high/low mapped from the existing dive-zone selection, dive starts exactly when the current tween starts, collider motion unchanged (animation is cosmetic over the same tween path). Crossfade transitions (`AnimationAction.crossFadeTo`, ~0.15 s). Delete `render/models.ts` builders only for figures replaced (pitch/goal/ball builders remain until M3).
✅ *Checkpoint M2 passed 2026-07-10.* Rigged characters live (kit = `Shirt` material only; feet-origin keeper wrapped in container group; CHARACTER_SCALE 0.53); clips wired Idle→RunUp(freeze)→Celebrate with correct reset-play-crossfade order (`reset()` cancels scheduled fades — never call it after `crossFadeTo`); procedural root-motion run-up driven by the mixer clock, with **deferred ball launch** (J-approved gameplay-timing exception): launch + keeper dive + `stepsSinceStrike` all fire at run-up completion, and outcome detection is gated behind a `ballLaunched` flag (a stationary ball during the pre-launch window otherwise trips the settle detector → phantom miss). Keeper dive remains procedural. Kick clip still pending from J (`TODO(M2b)`) — resolved 2026-07-12, see M2b addendum below. Budget: player.glb 109 kB, chunk ~1 MB gzipped.
✅ **M2c addendum (2026-07-10): `DiveL`/`DiveR` authored — wired and playtest-passed same day** (dives both sides, all four outcomes, saves still register; procedural tilt retired; `DIVE_CLIP_TIMESCALE` syncs clip extension to the 450 ms tween). — drafted programmatically via the Blender API (5-key blocking: ready 0/1 → anticipation 6 → push-off 11 → extension 16 → settle-hold 24, 30 fps, in-place) and hand-tuned by J; NOT derived from the pack's Jump/Roll clips, which remain in the file as unused references until the final-export purge and ride along harmlessly in interim GLBs. Clip name semantics: **DiveL = dive toward world −x (the shooter's "left" zones), DiveR = +x.** Wiring order changed from the original plan: dives are wired in-game BEFORE Kick exists (interim export #2); the dive clips replace the procedural tilt but the container tween path and collider motion stay untouched, and the tilt-sign convention becomes obsolete only for the keeper's mesh, not the physics. The kick animation is still pending and I will plug it in towards the end of phase 8. LICENSES.md must list DiveL/DiveR as original work (J + Claude-drafted, no third-party source). Original scope:

✅ **M2b addendum (2026-07-12):** `RunKick` wired (replaces `RunUp`) — a single Mixamo clip (one stride + kick, retargeted onto the rig, root travel flattened to in-place) at 30 fps, frames 0–40. The deferred launch (§M2 above) now fires at `RUNKICK_CONTACT_SEC` (frame 14/30, boot-to-ball contact), not at clip end; the character continues through the follow-through to frame 40 under `clampWhenFinished` while the ball is already in flight. `PLAYER_IDLE_POS` tightened to ~0.8 m travel (from ~1.37 m) to fit the one-stride clip without foot skate. `RunUp` retired to unused-rider status alongside `Jump`/`Roll` (Quaternius CC0-derived, still ships in the GLB until the final-export purge, no longer wired). `REQUIRED_CLIPS` updated to `Idle, RunKick, Celebrate, DiveL, DiveR`.

**M3 — Environment.** Stadium bowl + stands (CC0 props or simple custom geometry), goal net (cloth-look mesh, static or simple vertex ripple on goal), pitch texture (tiling, mipmapped), skybox/gradient, lighting pass (keep one directional shadow-caster; budget shadow map ≤ 2048²).
*Checkpoint M3: J playtest + Lighthouse spot-check on catalogue (must be unaffected — assets are lazy). Commit.*
✅ Checkpoint M3 passed 2026-07-11 after one revision pass (original build: main stand straddled the goal line at z=−11; pitch texture assumed goals at plane edges instead of mapping world coords). As-built: visual pitch plane enlarged to 80×60 (physics untouched — §4.3c visual-plane allowance), xToCanvas/zToCanvas mapping helpers unit-tested, stadium in render/stadium.ts with 2,368 world-space seat anchors (+Z faces pitch, identity scale — M4 consumes via setMatrixAt), gradient dome + matching fog horizon. M5 punch list started: net look refinement, fog distance tuning, stand detailing. 206 tests green; budget unchanged (~1 MB gzip + 123 kB glb).

**M4 — Crowd.** `render/crowd.ts`: `THREE.InstancedMesh`, ~2–4k low-poly seated figures, per-instance colour (`setColorAt`), idle sway via cheap vertex displacement or per-instance matrix bob updated at ≤ 15 Hz (not every frame), reaction spike on goal (amplitude ×3 for ~2 s), muted-palette so it reads as texture not noise. Dispose instanced geometry/material.
*Checkpoint M4: J playtest incl. frame-rate sanity on a modest machine. Commit.*

**M5 — Juice + gate.** Ball trail (short line/points trail, pooled), net ripple hook, subtle camera shake on goal (≤ 150 ms, respects `prefers-reduced-motion`), outcome UI polish. Final gate: `npm run check` green; all five portal games regression-played; exit/re-enter ×2; budget report ≤ 5 MB; `LICENSES.md` complete; diff scope per §0.2.
*Checkpoint M5 = phase gate → PR → CI green → J merges (merge commit).*

**M5 punch list — deferred from the 8a code audit (2026-07-12). Do NOT fix before M5.** The audit's Critical/Major findings were remediated at M3 (keeper mixer `uncacheRoot` root mismatch; factory-acquisition leak on failed model load; clip-inventory assertion; the vacuous disposal test; `LICENSES.md`). These remain open by decision:
- Net look refinement · fog distance tuning · stand detailing (carried from the M3 checkpoint).
- **m1** — derive the goal-line and keeper-standing-height literals from constants: `-11` is restated ~20× across `render/models.ts`, `render/world.ts` and `index.ts` instead of `-PENALTY_DISTANCE` (only `physics.ts` does it right), and the keeper's base `y = 1` is a bare literal in both `physics.ts` and `index.ts`.
- **m2** — consolidate the triple disposal registration: `render/world.ts` registers every scene mesh via a generic traverse, then re-registers the stadium and sky explicitly, and `index.ts` `destroy()` traverses again. Harmless (dispose is idempotent) but the "avoid double-dispose" comment says the opposite of what the code does.
- **m3** — hide the aim reticle and power meter outside the aiming/powering phases: `ui.ts` has no `hideAimReticle`/`hidePowerMeter`, so both stay on screen through flight, outcome, results and the menu.
- **m4** — call `ui.hideOutcome()` in `transitionToMenu()`: Escape during the outcome window leaves "GOAL!" rendered over the menu.
- **m5** — compute the reticle offset from the container width, not `window.innerWidth` (`ui.ts:244`): the reticle mis-tracks whenever the stage isn't full-bleed.
- **M5 (audit)** — cross-game import enforcement. PLAN §2.1 claims ESLint enforces it; the zones in `eslint.config.js` don't cover games→games (the Phase 1 note says so), and the suggested registry-test backstop was never built. No violation exists today.
- **m7** — `directionalLight.shadow.dispose()` is never called; the 2048² shadow map is the one resource outside both disposal paths (`forceContextLoss()` covers its GPU side today).
- Silence the jsdom `HTMLCanvasElement.prototype.getContext` console noise in tests — `buildPitchTexture`'s fallback re-triggers the same jsdom error it exists to dodge, and the phase DoD asks for zero console errors.

## 3. Known sharp edges (do not rediscover)

- **SkinnedMesh disposal:** disposing the mesh does NOT free the skeleton's bone texture — call `skeleton.boneTexture?.dispose()`; the assets module must track this.
- **Mixamo→Quaternius retarget:** bone-name mismatches are normal; retarget in Blender (e.g. Rokoko/Auto-Rig-Pro addon or manual constraint bake), NOT at runtime.
- **AnimationMixer time units are seconds;** the game loop delta is ms. Divide once, in one place.
- **Frustum culling on skinned meshes** can pop them out mid-dive: set `frustumCulled = false` on the two characters only (not the crowd).
- **InstancedMesh raycasting/shadows:** crowd must set `castShadow = false` (budget) and needs no raycasting.
- **`?url` asset imports** keep GLBs out of the JS bundle; confirm in the build report that assets are separate files under the striker chunk's directory.
- **`setKitColor` mutates loaded materials in place.** Player and keeper are independent only because `loadModel` runs twice with no cache — each mount gets its own material graph. Any future per-mount cache in `render/assets.ts` MUST clone the materials (or the whole scene) per consumer, or the keeper's `setKitColor` overwrites the player's kit.
- **Clip inventory is asserted at load** (`assertClipInventory` in `index.ts`, run inside the factory's acquisition try/catch). A GLB missing `Idle`/`RunKick`/`Celebrate`/`DiveL`/`DiveR` throws by name instead of soft-locking: a missing `RunKick` leaves the deferred launch unreachable, so the shot never resolves.
- **Blender 5.x:** `Action.fcurves` is gone — access via layers → strips → channelbags.
- **Mixamo retargets** put root travel on the armature object location (Y here), not a bone — flatten that channel's keys to first-frame value, keep X/Z sway/bob.
- **The factory owns what it built before it returns.** The shell only calls `destroy()` on an instance it actually received (`stage.ts`), so anything acquired before the factory resolves (renderer, scene world, rapier world) must be released by the factory's own catch — otherwise a failed GLB load strands a WebGL context and a rapier world per mount attempt.

## 3b. Blender workflow facts (player2.blend — learned in session, do not rediscover)

- Rig: Quaternius `CharacterArmature`, 32 bones, all-quaternion, scene at 30 fps. Model faces **−Y** in Blender (= +Z in game after glTF export). `Body` is the whole-figure root for posing (legs are its children); **legs are FK** (the FBX import dropped all IK constraints); **`Foot.L/R` and `PoleTarget.L/R` are parented to the root bone, NOT the legs** — foot bones must be keyed to follow leg ends or feet detach from the mesh.
- **Blender 5.1 slot gotcha:** an NLA strip whose `action_slot` is unbound exports as NOTHING (silent). After any Push Down, verify every strip has a slot (scriptable; this bit us twice).
- The glTF exporter in 'Actions' mode exports **every action datablock in the file**, regardless of NLA membership or shields — unwanted actions must be *deleted* (not just un-shielded) before export, or they ship in the GLB.
- Clip inventory contract: `Idle, RunKick, Celebrate, DiveL, DiveR`; `RunUp`/`Jump`/`Roll` are unused riders until the final-export purge. Donor objects `CharacterArmature.001`/`Body1` still in file (hidden), deleted at final cleanup. Provenance (corrected 2026-07-12): `Idle`, `RunKick` = Mixamo retarget (in-place, root flattened); `Celebrate`/`RunUp`/`Jump`/`Roll` = Quaternius CC0 (`RunUp` now unused); `DiveL`/`DiveR` = J-original.
- Export recipe (proven): select armature+Body → `export_scene.gltf` GLB, selected-only, `export_apply`, skins, animations mode ACTIONS, +Y up → gltfpack `-cc -kn` (`-kn` mandatory: material names drive the kit recolour).
- DiveL/DiveR: 5 keys at frames 0/1, 6, 11, 16 (extension), 24 (hold); J's ready stance keyed at frame 0 AND 1; mirrored via `pose.copy`/`paste(flipped=True)` per keyframe.

## 4. Definition of done (mirror at PR)

All M-gates passed · gameplay behavior byte-identical (physics/logic diffs empty) · lifecycle + disposal tests green incl. new fakes · ≤ 5 MB · zero console errors · catalogue Lighthouse unaffected · LICENSES.md complete · docs/striker-plan.md gains a one-line pointer to this phase's outcome.

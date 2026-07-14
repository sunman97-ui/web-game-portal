# Post-8a Hardening — Implementation Guide

**Status:** Closed 2026-07-14 at the M3 phase gate — all three milestones (M1 shell/platform, M2 striker, M3 small-game/template) implemented, checked and J-verified; remaining: commit, PR, CI green, merge to `main`. Backlog originally recorded 2026-07-12 (source: three-agent `src/` audit).
**Audience:** the implementing agent. Follow exactly; where this doc and your judgement conflict, this doc wins — if it seems wrong, STOP and flag to J instead of improvising.
**Prerequisite reading:** `PLAN.md` (§2 architecture, §3 gates), `CLAUDE.md`, `docs/templates/spec-template.md` (this doc's format), `docs/striker-visuals-plan.md` §M5 punch list (adjacent-but-separate scope — see §4b).

**Scheduling (J-decided 2026-07-12):** this work runs on its own branch (`post-8a-hardening`) off `main` **after** Phase 8a merges. Nothing here is urgent (no crashes in normal play); do not start it mid-8a.

## 0. Hard constraints (the blast radius)

1. **Permitted scope:** `src/platform/`, `src/shell/overlay.ts`, `src/shell/stage.ts`, `src/games/*/` (only the files named in §2, including `src/games/striker/audio.ts` — added 2026-07-13, see §5), `tests/`. Docs bookkeeping is also permitted at the gate — this file's own checkpoint markers, and the one-line `PLAN.md` §5 entry §6 requires (clarified 2026-07-14 at M3; §6 always demanded that entry, but §0.1 never listed `PLAN.md` as writable, so the two sections contradicted each other). No refactoring beyond the named fixes — in particular, do NOT take this branch as license for the platform-extraction work rejected in `docs/phase-7-assessment.md`.
2. **Frozen systems:** striker physics (`physics.ts`) and match/career *rules* stay byte-identical; the career fix (§2 H5) touches deserialization guards only. Contract-v1 (`src/platform/game-api.ts`) untouched.
3. **Budget:** no bundle-size impact expected; confirm striker chunk unchanged (±1 kB) at the gate — baseline is current `main` (post-Phase-8b, which already added ~354 lines of `audio.ts`), not the pre-8b figure this doc was originally written against.
4. **Lifecycle:** cleanup extends, never shrinks. No new disposables expected; the loop guard (H3) must not change `stop()`/`destroy()` semantics.
5. **No autonomous asset/binary fetching.** (None expected this phase.)
6. **Human-only facts:** none expected; if any licensing question surfaces, STOP for J.

## 1. Fixed decisions (no re-litigating — J-decided 2026-07-12)

- **Pause blocks ALL input.** Not a per-game fix by default: the root cause was `src/shell/overlay.ts` (capture handler passed through all keys except Escape/Tab, contradicting its own comment then at line 159). Fix there first; per-game gating only where the shell-level fix cannot reach (see §2 M1). **✅ Fixed at M1 (2026-07-13)** — see §2 M1 checkpoint.
- **Striker power is two presses** (confirm aim → lock power). The fix is the `event.repeat` guard + correcting the manifest's "Space (hold) power" wording — NOT a hold-and-release rebuild.
- **Vertical (high/low) aiming is deferred to Phase 8** as a feature. The dormant `aimHeight`/keeper high-low learning is by design until then — do not "fix" it here (see §4b).
- **Pause also stops ambient audio (J-decided 2026-07-13, added post-merge — see §5).** Phase 8b's radio (`audio.ts`) kept playing under the pause overlay because `pause()` (`index.ts`) only called `loop.stop()`. **✅ Fixed at M1 (2026-07-13)** — `pause()`/`resume()` now call `sfx.stopRadio()`/`sfx.startRadio()`, mirroring `transitionToMenu()`'s existing pattern (chosen over a dedicated pause/resume hook on `audio.ts` — J-decided), gated on `currentScene.type !== 'menu'` so pausing before Training/Match is picked doesn't spuriously start the radio. Not a separate mute state; not routed through `AudioBus.muted`. See §5.
- No new npm dependencies.

## 2. Milestones — STOP at each checkpoint

**M0 — Verify the audit's contested claims (no fixes).** The audit asserted, without tracing the DOM, that Minesweeper board clicks process while paused. The pause menu is a full backdrop modal (Phase 4), so this is likely false. Deliverable: a short findings note — (a) does any pointer event reach a game while the overlay is open (test Minesweeper + Breakout's pointer controls); (b) confirm the keyboard leak (Space reaching fishing's `tapReel`) and the focused-Resume-button interaction (Space both reels AND resumes); (c) reproduce the striker Space-repeat lock. This sets M1's exact scope.
*Checkpoint M0: J reviews the note. No commit unless the note is a docs file.*
*✅ 2026-07-13 — J manually verified all four scenarios in-browser; findings logged in §5. (a)/(d) confirmed as predicted; (b) leak confirmed but via a different mechanism than assumed (no scope change); (c) H4 re-confirmed live. M1 proceeds as scoped, unchanged.*

**M1 — Shell/platform fixes.** Per M0's findings:
- `overlay.ts`: capture-phase handler swallows ALL keydown (preventDefault + stopPropagation) except Tab-trap handling; Escape resumes as today. Make the code match its comment. (Audit H2 → root cause of H1.)
- `platform/helpers/loop.ts:21-27`: guard `tick()` so a throwing frame doesn't leave `running === true` with a dead RAF chain (audit H3). Surface the error (rethrow after cleanup or error hook) — do not swallow it silently. `stop()`/`start()` semantics unchanged; extend `tests/lifecycle.test.ts`.
- `shell/stage.ts:171`: debounce the window-resize fan-out (~100 ms trailing) (audit Medium).
- `audio.ts`/`index.ts` (added 2026-07-13, see §5): `pause()` stops the radio, `resume()` restarts it — mirror `transitionToMenu()`'s existing `sfx.stopRadio()` pattern, or add a dedicated pause hook if resuming mid-track is preferred; decide at M1 based on what feels right in playtest. SFX one-shots need no change — once this milestone's overlay fix lands, no keydown can reach the game while paused, so they can't fire.
- Per-game input gates ONLY if M0 found leaks the overlay fix can't close.
*Checkpoint M1: check green + J manually verifies pause in all five games (keys and clicks dead while paused, resume clean). Commit.*
*✅ 2026-07-13 — Implemented and verified. `overlay.ts` capture handler now swallows every
key (Escape→resume, Tab→focus trap, Enter/Space→explicit `.click()` on the focused button,
since native activation can't reach the target once `stopPropagation()` runs at capture phase
— J-decided over leaving Space/Enter inert, see §4). `loop.ts` guards a throwing `tick()`
(sets `running = false`, rethrows so the error still surfaces, doesn't reschedule a frame).
`stage.ts` debounces window resize ~100ms trailing. Striker's `pause()`/`resume()` stop/start
the radio via the mirror-`transitionToMenu()` pattern gated on `currentScene.type !== 'menu'`
(J-decided over a dedicated pause/resume hook — see §5 for the menu-guard correctness issue
this caught). `npm run check` green — typecheck, lint, 258 tests (5 new: 2 in
`overlay.test.ts`, 2 in `lifecycle.test.ts`, 1 in `tests/striker/lifecycle.test.ts`) —
independently re-run and confirmed, not taken solely from the implementing agent's report.
Contract-v1 verified untouched: `git diff` on `game-api.ts` is empty and its last touching
commit is still the original Phase 1 commit (`b7a0d3d`); no `GameInstance` method signature
changed in any touched file. J manually verified pause across all five games (keys/clicks
dead while paused, resume clean) plus striker's radio start/stop/silent-on-menu-pause and the
resize debounce. No per-game input gates were needed — M0's one confirmed leak (fishing) is
closed by the overlay fix alone, as predicted. Changed files: `src/shell/overlay.ts`,
`src/platform/helpers/loop.ts`, `src/shell/stage.ts`, `src/games/striker/index.ts`,
`tests/overlay.test.ts`, `tests/lifecycle.test.ts`, `tests/striker/lifecycle.test.ts`. Not yet
committed — J commits after this doc sign-off.*

**M2 — Striker fixes.**
- `index.ts:818-844` (shifted from the original audit's `761-787` by Phase 8b's audio wiring — re-verified 2026-07-13, same handler, same missing guard): `if (event.repeat) return;` on the Space/Enter handler (audit H4); update `manifest.ts` controls wording to the two-press reality. Note: without this guard, holding Space now also spams `sfx.kick()`/`sfx.whistle()` on every repeat — audibly obvious since Phase 8b, reinforcing this is still live.
- `logic/career.ts:70-92`: `Number.isFinite()` guards on `matchesPlayed`/`wins`/`goalsScored`/`streak` (audit H5 — note the audit overstated this: NaN `rating` is already rejected by its range check; the counters are the real hole). Unit tests: NaN and Infinity inputs → fresh/clamped values, never persisted back.
- Dead-code sweep: `keeper.rotation` defensive resets (`index.ts:395,533` — shifted from `367,483`; procedural tilt retired at M2c, still write-only, re-verified 2026-07-13) and the unread `inputState.powerKeyDown` (`index.ts:359,833,844` — shifted from `338,774,784`; `aimDirection` IS read at `index.ts:601` and is not dead, only `powerKeyDown` is write-only).
*Checkpoint M2: check green + J plays a full match (power feel unchanged apart from hold no longer mis-firing). Commit.*
*✅ 2026-07-13 — Implemented and verified. `index.ts`'s Space/Enter handler now guards OS
key-repeat: `event.preventDefault()` still fires on every keydown including repeats (J-decided
over guarding before preventDefault, to avoid reintroducing background page-scroll-while-holding-
Space — the handler is on `window`), and `if (event.repeat) return;` right after it skips the
aim/power game-logic, closing H4. `manifest.ts` controls wording corrected to the two-press
reality ("Space to confirm aim · Space again to lock power"). `career.ts`'s `deserializeCareer`
gained `Number.isFinite()` guards on `matchesPlayed`/`wins`/`goalsScored`/`streak` (H5); `rating`
left untouched, confirmed already safe via its existing range check. Dead-code sweep landed: both
`keeper.rotation.set(0,0,0)` defensive resets removed (`initializeNewShot()`/`transitionToMenu()`;
the one-time setup write in the keeper's construction block was left alone, out of this sweep's
scope) and `inputState.powerKeyDown` removed entirely (declaration + both writes) since
`aimDirection` is the only field in that object ever read. `npm run check` green — typecheck,
lint, 259 tests (1 new: NaN/Infinity counters regression test in `tests/striker/career.test.ts`)
— independently re-run and confirmed. Frozen-system check: `git diff` on `physics.ts` and
`game-api.ts` (contract-v1) both empty. J manually played a full match — power feel unchanged,
holding Space no longer mis-fires or spams SFX, manifest text confirmed, keeper/career/radio
behavior unchanged. Post-checkpoint cleanup (same day, J-authorized after review, not part of the
milestone's original scope): a byte-identical duplicate of `'pause()/resume() do not touch the
radio while still on the main menu'` was found in `tests/striker/lifecycle.test.ts` (both copies
ran and passed, harmless but redundant — a leftover from M1's edits to that file). J confirmed
removal after being shown the exact duplication; the second copy was deleted, `npm run check`
re-verified green (258 tests). Changed files: `src/games/striker/index.ts`,
`src/games/striker/manifest.ts`, `src/games/striker/logic/career.ts`,
`tests/striker/career.test.ts`, `tests/striker/lifecycle.test.ts`. Not yet committed — J commits
after this doc sign-off.*

**M3 — Small-game + template fixes, then gate.**
- `games/breakout/logic.ts:29-30,79-81`: cap `ballSpeed(level)` (audit: tunneling ~level 80).
- `games/_template/logic.ts:26-39`: fix the degenerate velocity-flip when the bounding box is smaller than the sprite (this file is what `new-game` copies).
- `platform/helpers/sound.ts:33-34`: guard zero/near-zero duration before `exponentialRampToValueAtTime`.
- Gate: `npm run check` green; all five games regression-played incl. pause behavior; striker chunk size unchanged; this doc's markers updated and Status → Closed.
*Checkpoint M3 = phase gate → PR → CI green → J merges (merge commit).*
*✅ 2026-07-14 — Implemented and verified. `breakout/logic.ts` gained `MAX_SPEED = 1.25` and
`ballSpeed()` now returns `Math.min(MAX_SPEED, ...)`: at the 8 ms `MAX_SUBSTEP_MS` ceiling the
ball travels at most 10 world units per substep, half the paddle's ~20-unit capture window
(`PADDLE_H + 2 * BALL_R`), so it can no longer tunnel. Cap bites at ~level 36; the level ramp
below that is untouched (J-decided over a tighter 2.0 cap or a speed-scaled substep — see §5).
`_template/logic.ts`'s `tick()` now derives `maxX`/`maxY` and sets velocity by sign
(`Math.abs`/`-Math.abs`) instead of flipping it, with a degenerate branch that pins the axis to 0
and leaves velocity alone when the box is smaller than the sprite — closing the every-tick
direction flip. `platform/helpers/sound.ts`'s `play()` returns early on a non-finite or
non-positive duration, before the `AudioContext` is constructed (J-decided: skip silently rather
than clamp to a 1 ms floor — a caller that asks for no tone gets no tone; see §5). `npm run check`
green — typecheck, lint, 263 tests (5 new: 2 in `breakout-logic.test.ts`, 1 in `sound.test.ts`,
2 in the new `tests/template-logic.test.ts`, the template's first test file) — independently
re-run and confirmed, not taken from the implementing agent's report. Frozen-system check:
`git diff` on `physics.ts` and `game-api.ts` (contract-v1) both empty. Budget: `npm run build`
green, striker chunk 2,931.06 kB — M3 touches no striker file, so it is unchanged within the
±1 kB gate. J regression-played all five games incl. pause behavior, zero console errors.
Changed files: `src/games/breakout/logic.ts`, `src/games/_template/logic.ts`,
`src/platform/helpers/sound.ts`, `tests/breakout-logic.test.ts`, `tests/sound.test.ts`,
`tests/template-logic.test.ts` (new). Not yet committed — J commits after this doc sign-off.*

## 3. Checkpoint report format (mandatory at every STOP)

Per `docs/templates/spec-template.md` §3: check result run last; budget confirmation; changed files with one-line reasons, verified by re-reading files (not `git diff` alone); deviations with justification or "none"; what J should look at. Then STOP — no commits/pushes/installs; J runs those.

## 4. Known sharp edges (do not rediscover)

- **The overlay's focused Resume button:** while paused, focus sits on Resume, so Space triggers a button click (resume) *in addition to* any leaked game handler — true pre-M1. **✅ Resolved at M1 (2026-07-13):** once `overlay.ts` calls `stopPropagation()` on every keydown at capture phase, the event never reaches the target, so native Space/Enter-activates-button no longer fires on its own. J decided to keep it working rather than let it go inert: the capture handler now explicitly calls `.click()` on `document.activeElement` for Enter/Space when it's one of the three menu buttons, preserving keyboard access to Sound/Exit (not just Escape-to-resume).
- **`loop.ts` `running` flag:** `frame()` re-schedules only when `running` is still true after `tick()` — a tick that calls `stop()` must stay honored by any guard added.
- **jsdom has no WebGL/canvas:** platform/shell tests use the established fake/spy patterns in `tests/` — do not construct real renderers.
- *(Write-back rule: add edges learned mid-phase here in the milestone's closing commit.)*

## 4b. Known non-issues / already decided (do not report or "fix")

- **Vertical aim / dormant keeper high-low learning** — deferred to Phase 8 by J (2026-07-12); record in Phase 8's scope, not a bug.
- **Everything on the 8a M5 punch list** (`docs/striker-visuals-plan.md` §M5 punch list): reticle `window.innerWidth` (m5), −11/`PENALTY_DISTANCE` literals (m1), triple disposal registration (m2), reticle/meter hide (m3), `hideOutcome` on Escape (m4), cross-game lint enforcement, shadow-map dispose (m7), jsdom console noise. Those land at 8a's M5, not here. No duplication between the two lists.
- **Cross-game code duplication (RenderInfo/drawOverlay/DPR/best-score)** — extraction assessed and REJECTED in `docs/phase-7-assessment.md`; revisit trigger is a second engine game, not this branch.
- **Storage per-key schema versioning** — the platform envelope + discard-on-mismatch is a documented, accepted trade-off (PLAN §3); per-key schema evolution is each game's responsibility.
- **`physics.ts:191-194` per-substep allocation** — noted, declined: no measured frame-time problem; revisit only if profiling says so.
- **`catalogue.ts:136-138` unescaped selector interpolation** — currently safe (manifest IDs are kebab-case-validated by the registry tests); noted for awareness, no action.
- **Audit corrections on record:** NaN `rating` cannot corrupt (range check rejects it — only counters can); the Minesweeper click "exploit" was asserted without tracing the modal backdrop (M0 verifies); severity framing — scores are local-only (PLAN §6 excludes leaderboards), so these are correctness bugs, not exploits.

## 5. Deferred findings & approved exceptions (living, dated)

- **2026-07-13 — Doc corrected post-merge, before opening the branch:** this doc predates
  Phase 8b (striker audio), which landed on `main` after this doc was written. Corrections
  made: (a) M2's three `index.ts` line references shifted (audio wiring added ~55 lines) —
  updated to current values, findings re-verified still accurate; (b) §0.3 budget baseline
  re-anchored to post-8b `main` so the chunk-size gate doesn't spuriously flag Phase 8b's
  own already-approved growth; (c) `audio.ts` added to M1's permitted scope and a fix added
  (§1, §2 M1) — Phase 8b's radio (`audio.ts`) has no pause hook, so it keeps playing under
  the pause overlay; J decided this belongs in M1, same root cause class as the rest of that
  milestone (pause should actually stop things). No milestone's substance changed, only
  scope/references.

- **2026-07-13 — M0 findings (J manual-verified, code-traced to confirm mechanism):**
  (a) Minesweeper/Breakout: no leak — board clicks dead while paused, audit claim false as
  predicted. Note: Escape is each game's own exit-to-catalogue shortcut, not the pause key
  (pause is the Pause button / `P`, wired in `main.ts:72-81`) — not a bug, just a naming
  trap for anyone re-testing this. (b) Fishing: real leak, but not the one §4 assumed —
  Space does NOT resume via the focused button (fishing's own handler calls
  `event.preventDefault()` unconditionally on Space, `fishing/index.ts:56-57`, which
  suppresses that). Instead, Space still reaches `tapReel()`/`start()` and silently mutates
  `FishingState` while paused (rendering is halted by `loop.stop()`, so it's invisible until
  resume). Root cause confirmed as H1/H2 exactly as already diagnosed in §1 — `overlay.ts`'s
  capture listener only intercepts Escape/Tab today, not all keys. No new scope: M1's
  planned overlay fix closes this. §4's "focused Resume button" sharp edge is superseded for
  fishing by this finding — re-verify at M1 whether it still applies to any other game.
  (c) Striker H4 re-confirmed live: holding Space *looks* like two clean presses because
  OS key-repeat fires a second `keydown` a few hundred ms in, landing on `powering` and
  auto-locking power on the repeat's timing, not the player's — still needs the
  `event.repeat` guard at M2 as written. (d) Striker radio-under-pause confirmed exactly as
  §1 describes (Pause button/`P` leaves it playing; Escape-to-menu already stops it via
  `transitionToMenu()`'s existing `sfx.stopRadio()` — different code path). No milestone's
  scope changed by these findings; M1 proceeds as written.

- **2026-07-13 — M1 decisions locked and implemented:** two items §2 M1 left open were
  decided by J before implementation, not left to the implementing agent's judgment: (a)
  Enter/Space in the pause menu explicitly activates the focused button (`.click()` on
  `document.activeElement`) rather than going inert, since `stopPropagation()` at capture
  phase now prevents native button activation from firing on its own — see §4. (b) Striker's
  radio pause/resume mirrors `transitionToMenu()`'s existing `sfx.stopRadio()`/`startRadio()`
  pattern rather than adding dedicated `pauseRadio()`/`resumeRadio()` hooks to `audio.ts` —
  see §1. A correctness issue surfaced while specifying (b), caught before implementation:
  naively calling `sfx.startRadio()` unconditionally on every `resume()` would start the
  radio even when pausing while still on striker's own main menu (before Training/Match is
  picked, where the radio was never started). `currentScene.type`
  (`'menu' | 'training' | 'match' | 'results'`) correlates exactly with whether the radio
  should be active, so both `pause()` and `resume()` gate on `currentScene.type !== 'menu'`.
  Regression test: `tests/striker/lifecycle.test.ts` — "pause()/resume() do not touch the
  radio while still on the main menu".

- **2026-07-13 — M2 checkpoint, pre-existing duplicate found and removed:** while re-reading
  `tests/striker/lifecycle.test.ts` in full for M2's own verification, found the M1-added
  regression test above (`'pause()/resume() do not touch the radio while still on the main
  menu'`) was present twice, byte-identical, both copies passing (harmless redundancy, not a
  bug — likely an M1 authoring artifact, not caught by M1's own checkpoint review). Out of
  M2's declared scope (that file wasn't in M2's permitted-file list), so flagged to J rather
  than fixed silently. J reviewed and confirmed the duplication, authorized removal same day;
  the second copy was deleted, one copy remains, `npm run check` re-verified green
  (259 → 258 tests).

- **2026-07-14 — M3 decisions locked before implementation:** the milestone specified *what* to
  fix but not the values, so both were J-decided rather than left to the implementing agent.
  (a) Breakout's speed ceiling is `MAX_SPEED = 1.25` (~level 36), chosen for margin: the real
  failure point is ~2.5 (above which 8 ms of travel exceeds the paddle's ~20-unit capture
  window), and 1.25 keeps per-substep travel at half that window, so the fix survives future
  paddle/substep tuning. Rejected: a tighter 2.0 cap (hugs the failure point) and scaling
  `MAX_SUBSTEP_MS` down with speed (no difficulty ceiling, but changes tick cost and deviates
  from §2 M3's stated fix). Level 36 is far past reachable play, so the cap is invisible in
  practice. (b) `sound.ts` skips playback entirely for a non-finite/non-positive duration rather
  than clamping to a 1 ms floor — a zero-length tone is inaudible anyway, and clamping would
  invent sound the caller never asked for. No in-repo caller passes a bad duration today (snake
  and fishing pass fixed positive constants), so this is purely defensive — it matters because
  `sound.ts` is platform surface that every future game calls. (c) Not a J call but worth
  recording: the `_template` fix is written as set-by-sign (`Math.abs`) rather than flip
  (`vx = -vx`), matching the idiom `breakout/logic.ts` already uses for its wall bounces, since
  `_template` is what `new-game` copies and should model the house style. The template had no
  test file at all before M3; it has one now.

## 6. Definition of done (mirror at PR)

All M-gates passed · striker physics/rules byte-identical · contract-v1 untouched · lifecycle tests green · zero console errors · all five games regression-played with pause verified · chunk size unchanged · this doc's markers current and Status → Closed · PLAN.md §5 gains a one-line entry for this unit.

## 7. If stuck

Report: (a) what you tried, (b) the exact error, (c) your proposed fix — then WAIT. Do not work around a blocker by touching files outside scope, weakening a test or lint rule, or adding a dependency.

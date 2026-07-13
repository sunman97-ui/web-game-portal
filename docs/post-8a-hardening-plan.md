# Post-8a Hardening — Implementation Guide

**Status:** Living — backlog recorded 2026-07-12 (source: three-agent `src/` audit); becomes the active guide when the branch opens. Marked Closed at its phase gate.
**Audience:** the implementing agent. Follow exactly; where this doc and your judgement conflict, this doc wins — if it seems wrong, STOP and flag to J instead of improvising.
**Prerequisite reading:** `PLAN.md` (§2 architecture, §3 gates), `CLAUDE.md`, `docs/templates/spec-template.md` (this doc's format), `docs/striker-visuals-plan.md` §M5 punch list (adjacent-but-separate scope — see §4b).

**Scheduling (J-decided 2026-07-12):** this work runs on its own branch (`post-8a-hardening`) off `main` **after** Phase 8a merges. Nothing here is urgent (no crashes in normal play); do not start it mid-8a.

## 0. Hard constraints (the blast radius)

1. **Permitted scope:** `src/platform/`, `src/shell/overlay.ts`, `src/shell/stage.ts`, `src/games/*/` (only the files named in §2), `tests/`. No refactoring beyond the named fixes — in particular, do NOT take this branch as license for the platform-extraction work rejected in `docs/phase-7-assessment.md`.
2. **Frozen systems:** striker physics (`physics.ts`) and match/career *rules* stay byte-identical; the career fix (§2 H5) touches deserialization guards only. Contract-v1 (`src/platform/game-api.ts`) untouched.
3. **Budget:** no bundle-size impact expected; confirm striker chunk unchanged (±1 kB) at the gate.
4. **Lifecycle:** cleanup extends, never shrinks. No new disposables expected; the loop guard (H3) must not change `stop()`/`destroy()` semantics.
5. **No autonomous asset/binary fetching.** (None expected this phase.)
6. **Human-only facts:** none expected; if any licensing question surfaces, STOP for J.

## 1. Fixed decisions (no re-litigating — J-decided 2026-07-12)

- **Pause blocks ALL input.** Not a per-game fix by default: the root cause is `src/shell/overlay.ts` (capture handler passes through all keys except Escape/Tab, contradicting its own comment at line 159). Fix there first; per-game gating only where the shell-level fix cannot reach (see §2 M1).
- **Striker power is two presses** (confirm aim → lock power). The fix is the `event.repeat` guard + correcting the manifest's "Space (hold) power" wording — NOT a hold-and-release rebuild.
- **Vertical (high/low) aiming is deferred to Phase 8** as a feature. The dormant `aimHeight`/keeper high-low learning is by design until then — do not "fix" it here (see §4b).
- No new npm dependencies.

## 2. Milestones — STOP at each checkpoint

**M0 — Verify the audit's contested claims (no fixes).** The audit asserted, without tracing the DOM, that Minesweeper board clicks process while paused. The pause menu is a full backdrop modal (Phase 4), so this is likely false. Deliverable: a short findings note — (a) does any pointer event reach a game while the overlay is open (test Minesweeper + Breakout's pointer controls); (b) confirm the keyboard leak (Space reaching fishing's `tapReel`) and the focused-Resume-button interaction (Space both reels AND resumes); (c) reproduce the striker Space-repeat lock. This sets M1's exact scope.
*Checkpoint M0: J reviews the note. No commit unless the note is a docs file.*

**M1 — Shell/platform fixes.** Per M0's findings:
- `overlay.ts`: capture-phase handler swallows ALL keydown (preventDefault + stopPropagation) except Tab-trap handling; Escape resumes as today. Make the code match its comment. (Audit H2 → root cause of H1.)
- `platform/helpers/loop.ts:21-27`: guard `tick()` so a throwing frame doesn't leave `running === true` with a dead RAF chain (audit H3). Surface the error (rethrow after cleanup or error hook) — do not swallow it silently. `stop()`/`start()` semantics unchanged; extend `tests/lifecycle.test.ts`.
- `shell/stage.ts:171`: debounce the window-resize fan-out (~100 ms trailing) (audit Medium).
- Per-game input gates ONLY if M0 found leaks the overlay fix can't close.
*Checkpoint M1: check green + J manually verifies pause in all five games (keys and clicks dead while paused, resume clean). Commit.*

**M2 — Striker fixes.**
- `index.ts:761-787`: `if (event.repeat) return;` on the Space/Enter handler (audit H4); update `manifest.ts` controls wording to the two-press reality.
- `logic/career.ts:70-92`: `Number.isFinite()` guards on `matchesPlayed`/`wins`/`goalsScored`/`streak` (audit H5 — note the audit overstated this: NaN `rating` is already rejected by its range check; the counters are the real hole). Unit tests: NaN and Infinity inputs → fresh/clamped values, never persisted back.
- Dead-code sweep: `keeper.rotation` defensive resets (`index.ts:367,483` — procedural tilt retired at M2c) and the unread `inputState` remnants (`index.ts:338,774,784`).
*Checkpoint M2: check green + J plays a full match (power feel unchanged apart from hold no longer mis-firing). Commit.*

**M3 — Small-game + template fixes, then gate.**
- `games/breakout/logic.ts:29-30,79-81`: cap `ballSpeed(level)` (audit: tunneling ~level 80).
- `games/_template/logic.ts:26-39`: fix the degenerate velocity-flip when the bounding box is smaller than the sprite (this file is what `new-game` copies).
- `platform/helpers/sound.ts:33-34`: guard zero/near-zero duration before `exponentialRampToValueAtTime`.
- Gate: `npm run check` green; all five games regression-played incl. pause behavior; striker chunk size unchanged; this doc's markers updated and Status → Closed.
*Checkpoint M3 = phase gate → PR → CI green → J merges (merge commit).*

## 3. Checkpoint report format (mandatory at every STOP)

Per `docs/templates/spec-template.md` §3: check result run last; budget confirmation; changed files with one-line reasons, verified by re-reading files (not `git diff` alone); deviations with justification or "none"; what J should look at. Then STOP — no commits/pushes/installs; J runs those.

## 4. Known sharp edges (do not rediscover)

- **The overlay's focused Resume button:** while paused, focus sits on Resume, so Space triggers a button click (resume) *in addition to* any leaked game handler. After the M1 fix, verify Space still activates the focused button OR is reserved — decide and document which at M1.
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

- *(empty — entries added here with date + target if anything out-of-scope surfaces mid-phase)*

## 6. Definition of done (mirror at PR)

All M-gates passed · striker physics/rules byte-identical · contract-v1 untouched · lifecycle tests green · zero console errors · all five games regression-played with pause verified · chunk size unchanged · this doc's markers current and Status → Closed · PLAN.md §5 gains a one-line entry for this unit.

## 7. If stuck

Report: (a) what you tried, (b) the exact error, (c) your proposed fix — then WAIT. Do not work around a blocker by touching files outside scope, weakening a test or lint rule, or adding a dependency.

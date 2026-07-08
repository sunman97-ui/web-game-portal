# Phase 7 — Platform v2 Extraction Assessment

**Date:** 2026-07-08 · **Input:** the Striker spike (Phase 6, `src/games/striker/`) · **Decision owner:** J
**PLAN.md context:** Phase 7 is conditional — "skipping this phase is a valid outcome" if nothing warrants extraction.

## 1. Extraction criteria

A piece of the spike qualifies for promotion into `src/platform/` only if **all four** hold:

1. **Second consumer:** a concrete second game needs it now or imminently. (Phase 8 expands Striker itself — the same consumer, not a second one. The first true second consumer is the next 3D game, which per J's direction comes after Phases 7–9.)
2. **Stable shape:** the abstraction would be identical for both consumers without speculative parameters.
3. **Positive cost balance:** extracting now is cheaper than a second game re-deriving the piece later with the docs in hand.
4. **No leakage:** nothing game-specific would enter the platform layer.

These operationalise PLAN.md's "proven-reusable" (which was deliberately left undefined until a real spike existed).

## 2. Candidate-by-candidate verdicts

| Candidate (from PLAN.md Phase 7) | What the spike showed | Verdict |
|---|---|---|
| **GLTF asset loader** | Never built — procedural models (Three.js primitives) proved sufficient for a full game. | **Skip** (fails criterion 1: zero consumers — not even Striker uses one) |
| **Scene/state-machine helper** | `scenes.ts` exists but is deeply Striker-shaped (shot flow, match rounds, results). A generic scene machine would be a trivial string-union switch — less code than its own documentation. | **Skip** (fails 2 and 3) |
| **Save-slot storage v2** | Striker persists one small career object through the existing v1 `ScopedStorage` envelope with zero friction. No slot management, no size pressure. | **Skip / defer to first real demand** (fails 1; Phase 8 may create demand — revisit then) |
| **Physics/render DI seam** (`createGame(ctx, deps)`) | The spike's most valuable discovery — enabled full lifecycle testing without WebGL/WASM in jsdom. But it is a *pattern* (≈10 lines of shape), not extractable code: the deps are game-specific types. | **Promote as documented convention**, not platform code |
| **GL/physics disposal checklist** (striker-plan §4.4) | Prevented GPU/WASM leaks; generalises to any WebGL/WASM game. Also a pattern — the traversal is ~15 lines and depends on the game's own scene graph. | **Promote as documented convention** |
| **Tuning-constants module** (`logic/constants.ts` single source) | Kept three review cycles of balance changes to one file. Convention, zero code to share. | **Promote as documented convention** |

## 3. Decision

**Skip code extraction; no contract-v2; promote the three proven patterns into `docs/adding-a-game.md` as a "Games with engines (3D/WebGL/WASM)" section.** Contract-v1 remains the sole contract, untouched and frozen. The `apiVersion` mechanism is intentionally **not** designed now — designing a versioning scheme with zero v2 consumers is speculation; the spike-then-extract principle that produced a correct contract-v1 applies equally here.

**Revisit trigger (recorded):** when the *second* 3D/engine game is greenlit (post-Phase 9 per J), re-run this assessment before writing that game. At that point the candidates most likely to flip to "extract" are: an asset loader (if the new game uses real GLTF assets), and save-slot storage v2 (if either game's persistence outgrows the envelope). That future extraction should follow the same additive rules PLAN.md Phase 7 already states: v1 games byte-identical, shell hosts both versions.

## 4. Why this is the right call (justification summary)

The strongest evidence is what the spike *didn't* need: no shell changes, no platform changes, no contract changes, no asset pipeline — a full 3D physics game shipped inside one game folder against contract-v1 as-is. The portal's modularity property held under its hardest test to date. Extracting single-consumer abstractions now would create maintenance surface and API commitments with no second consumer to validate their shape — the exact failure mode ("design an SDK before knowing what's shared") this project has twice avoided deliberately. Documentation captures 100% of the transferable knowledge at ~0% of the API-commitment cost, and makes the eventual extraction (when a real second consumer exists) cheaper and better-informed.

*Done-when mapping (PLAN.md Phase 7): "a documented decision to skip" — this document, plus the docs/adding-a-game.md conventions section, plus a dated one-line record in PLAN.md Phase 7.*

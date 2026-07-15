# CLAUDE.md — web-game-portal

## Source of truth

- `PLAN.md` at the repo root defines the architecture, game contract, phases, and locked decisions. Read it before any work.
- Decisions marked **locked** in PLAN.md are not revisited unless J explicitly asks.

## Architecture rules (enforce in every change)

- **Boundary rule:** the shell imports nothing from `src/games/<id>/` except `manifest.ts` and `index.ts`; games import nothing outside their own folder except `src/platform/`; games never import each other. Enforcement is split (corrected 2026-07-14 — this previously claimed blanket ESLint enforcement): ESLint `import/no-restricted-paths` covers the shell/platform/main ↔ games zones; the **game→game** ban isn't expressible as an ESLint zone and is enforced by a test instead (`tests/registry.test.ts`, "cross-game import boundary"). Both run in `npm run check`. Do not weaken either to make a change easier.
- Every game implements the contract in `src/platform/game-api.ts`. `destroy()` must cancel RAF and remove all listeners.
- Game internals follow the logic/render split (PLAN.md §2.6): pure logic module, thin renderer.
- Adding a game must never require shell changes. If a change would break that property, stop and flag it.

## Branching & publication (from Phase 7)

- The repo is on GitHub as a **private** repository. Never configure Cloudflare Pages, GitHub Pages, or any deployment before Phase 11 — publishing is not deploying (PLAN.md §4).
- All work happens on short-lived branches off `main`, named per unit of work (e.g. `phase-7-extraction`). Never commit directly to `main`.
- Branches merge to `main` only via GitHub PR, only at a J-approved checkpoint, only with CI green. Use merge commits (not squash) to preserve per-logical-unit history.
- `main` is always the last approved, verified state. If a branch goes wrong, abandon it — never rewrite `main`.

## Working style

- Work phase by phase per PLAN.md §5. At each phase start, outline the intended steps and wait for approval before executing; summarize briefly when the phase's "done when" criteria pass.
- When drafting an implementation guide for a phase or feature (a new `docs/*-plan.md` or spec), follow `docs/templates/spec-template.md` exactly — structure, checkpoint protocol, and report format included. This applies ONLY to phase/feature implementation guides, not to other documentation.
- Before deleting, overwriting, or renaming any existing file, show the change and wait for confirmation.
- Commit per logical unit. A phase is done only when `npm run check` (typecheck + lint + test) is green and the work is committed.
- Do not generate `*.diff` files; J reviews changes via git.
- *NEVER* Automatically run git (commit, push or checkout) or npm (run dev, build or install) commands without confirmation.

## Environment

- Windows, PowerShell syntax (not bash), VS Code. Node version per `.nvmrc`.
- Never commit `node_modules/`, `dist/`, or secrets.

# Aesthetics & Branding — Implementation Guide (Phase 9)

**Status:** Living while the phase is in flight → mark Closed at the phase gate.
**Audience:** the implementing agent. Follow exactly; where this doc and your
judgement conflict, this doc wins — if it seems wrong, STOP and flag to J
instead of improvising.
**Prerequisite reading:** `PLAN.md` (global architecture + locked decisions, esp.
§2.1 boundary rule, §3 quality gates, §5 Phase 9), `docs/templates/spec-template.md`
(the format this guide follows).

This guide implements PLAN.md §5 Phase 9 — *"Step 1: design exploration — 2–3
portal identity options (name, logo, palette, typography, tile art direction)
presented for J's selection. Step 2: implement the chosen identity across
catalogue, overlay, stage chrome, favicon, README."* Done-when: consistent
identity applied · Lighthouse **Perf ≥ 95, A11y 100** · all gates green.

### Context: what already happened on this branch

Branch `phase9-aesthetics-branding` already carries commit
`79b152279a4d83319b6c6db91551871021ad2a2a` — *"shell: homepage hero banner +
vibrant theme refresh"* (4 files: `src/main.ts`, `src/shell/catalogue.ts`, new
`src/shell/hero.ts`, `src/shell/theme.css`). Per J's decision it is treated as
**one draft candidate** (a violet/lime direction), **not** a locked outcome —
M1 puts it up against 1–2 genuinely different directions and J picks. The draft
also introduced two things this phase must reconcile (see §4): a **render-blocking
remote font `@import`** (`theme.css:3`) and a **duplicate `<h1>`** on the home
route (the shell title and the hero title are both `<h1>`).

## 0. Hard constraints (the blast radius)

1. **Permitted scope:** touch ONLY —
   - `PLAN.md` — **M0 only** (phase renumber + status refresh).
   - `docs/phase-9-aesthetics-plan.md` — this guide (living: checkpoint markers,
     sharp edges, §5, and the M1 selection get written back into it).
   - `src/shell/theme.css`, `src/shell/hero.ts`, `src/shell/catalogue.ts`,
     `src/main.ts` — shell UI + identity.
   - `src/shell/overlay.ts`, `src/shell/stage.ts` — **only** where identity
     genuinely requires a markup/text change; prefer CSS-only via `theme.css`.
   - `index.html` — `<title>`, `theme-color`, meta description.
   - `public/favicon.svg`, `public/fonts/**` (new), `public/fonts/LICENSES.md`
     (new).
   - `README.md` — name + intro.
   - `tests/overlay.test.ts` — **only** if an overlay text/markup change forces
     it (keep the assertion honest; do not weaken it to pass).

   No refactoring outside scope, however tempting. Any file not in this list is
   out of bounds — if a change seems to need one, STOP (§7).

2. **Frozen systems (behavior byte-identical):**
   - `src/games/**` — **nothing**. The boundary rule (PLAN.md §2.1) holds; the
     "adding a game touches zero shell code" property must survive this phase.
   - `src/platform/**` — contract-v1 is frozen; no changes.
   - Routing / registry / filter **logic** — visual only; no behavioral change to
     `router.ts`, `registry.ts`, `filter.ts`.
   - **Storage namespace** — the `gp:<gameId>:` prefix is name-independent, so a
     portal rename requires **no** save migration and must not introduce one.
   - `git diff` outside the §0.1 scope list must be empty at the PR.

3. **Budget / perf gate:**
   - **Lighthouse (mobile): Perf ≥ 95, A11y 100** (PLAN.md §5 Phase 9). Phase 5
     baseline was Perf 99 / A11y 100 — do not regress it.
   - **No runtime external network requests.** Fonts are self-hosted; there must
     be **zero** calls to `fonts.googleapis.com` / `fonts.gstatic.com` (or any
     third party) at runtime. Verify in DevTools Network with cache disabled.
   - **Self-hosted font weight:** latin-subset `woff2` only; keep total added
     font payload lean (target ≲ 150 KB across all faces/weights shipped). Report
     the number at the M2 checkpoint.
   - **Tile art adds zero image assets** (procedural restyle — see §1).

4. **Lifecycle:** no new disposables this phase. The identity work is pure
   presentation — `hero.ts` renders an `<a>` (no listeners/RAF), CSS adds no
   runtime resources. `tests/lifecycle.test.ts` and the striker disposal tests
   are expected to remain **unchanged**; if any milestone would add a listener,
   timer, or RAF, STOP and flag it — that is a scope change.

5. **No autonomous asset/binary fetching.** J downloads all binaries. Fonts
   (`woff2`) and any logo/image binaries are assets: when one is needed, STOP and
   give exact instructions (what, source URL, subset/format settings, target
   path). Do not fetch or generate font binaries autonomously.

6. **Human-only facts.** Font/asset provenance and licensing require J's explicit
   confirmation — never infer. Every self-hosted font gets a
   `public/fonts/LICENSES.md` row (family, source, license, date) signed off by J
   before its commit.

## 1. Fixed decisions (no re-litigating)

- **Two-step phase, one guide.** M0 = PLAN.md housekeeping; **M1 = design
  exploration → J selects**; M2+ implement the selection. Concrete
  identity values are deliberately left as `⟨TBD-M1⟩` below and are filled into
  this section **at the M1 checkpoint**, not before.
- **Selection medium:** the 2–3 options are presented as a **single interactive
  Artifact** (self-contained HTML, theme-aware) so J can compare them
  side-by-side in a browser. The Artifact is an exploration tool — it is **not**
  committed to the repo (lives in the session scratchpad / hosted artifact).
- **Portal name is open to change** (J's call). If the chosen identity renames
  the portal, the new name propagates to: the header (`main.ts`), `index.html`
  `<title>`, `README.md` h1 + intro, and the favicon concept. No storage/save
  impact (see §0.2).
- **Tile art = procedural restyle**, not real thumbnails. Keep the CSS-gradient +
  first-letter monogram tiles (`catalogue.ts` `.tile-art`); restyle to the chosen
  identity. No per-game image assets this phase (revisit trigger in §4b).
- **Fonts self-hosted, no new npm deps.** Vendor `woff2` under `public/fonts/`,
  declare `@font-face` (with `font-display: swap`) in `theme.css`, drop the remote
  `@import`. Fonts are static assets, not dependencies — the repo's zero-new-dep
  posture holds.
- **Module ownership:** all styling flows from `theme.css` variables (as today —
  `:root` custom properties). Structural/markup changes stay minimal and live in
  the shell files that already own them (`main.ts` header, `hero.ts` hero,
  `catalogue.ts` tiles). Games and platform own nothing here.
- **Chosen identity (filled at M1):** name `⟨TBD-M1⟩` · palette `⟨TBD-M1 hexes:
  bg/panel/border/text/muted/accent/accent-2/danger⟩` · display font
  `⟨TBD-M1⟩` · body font `⟨TBD-M1⟩` · logo direction `⟨TBD-M1⟩` · tile-art
  direction `⟨TBD-M1⟩`.
- **Licensing:** every self-hosted font gets a `public/fonts/LICENSES.md` row
  (source, license, date) before its commit — subject to §0.6.

## 2. Milestones — STOP at each checkpoint

*Each milestone ends in a STOP; never batch milestones. The ✅ + date +
as-built summary marker is written into this doc IN that milestone's closing
commit, not after. M1 additionally writes the chosen identity into §1.*

**M0 — PLAN.md renumber & status refresh (housekeeping).** No app code. In
`PLAN.md` §5: rename **"Phase 8 — Full career game (optional)"** → **"Phase 10 —
Full career game (optional)"** and move that block to sit **after** Phase 9;
rename **"Phase 10 — Deploy"** → **"Phase 11 — Deploy"**. Fix every cross-
reference that names those numbers:
  - §4 (line ~181): *"Do not deploy before Phase 10 (the final phase)"* and
    *"happens only in Phase 10"* → **Phase 11**; and *"before Phase 10"* (~183).
  - §4 (~185): *"pulled forward from Phase 10"* → **Phase 11**.
  - §7 (~231): *"quarantined in optional Phase 8"* → **optional Phase 10**.
  - Status line (line 4): drop *"next: Phase 8 (optional)"*; record Phase 9 in
    flight (this guide) and that the career/deploy phases are renumbered to
    10/11. Leave historical notes (e.g. *"Phases 6–10 added 2026-07-07"*)
    untouched — they are dated records, not forward pointers.
  Sweep the whole file for any other bare "Phase 8"/"Phase 10" that now means the
  career/deploy phase and fix it; do not change phase numbers 0–7, 8a, 8b, or the
  post-8a hardening entry.
*Checkpoint M0: J reads the `PLAN.md` diff and confirms the renumber is complete
and internally consistent. Commit `docs(plan): renumber career→P10, deploy→P11;
open Phase 9`.*
> ✅ **M0 done 2026-07-15.** `PLAN.md` renumbered: career game (old Phase 8) →
> **Phase 10**, block moved below Phase 9; Deploy (old Phase 10) → **Phase 11**.
> Cross-refs updated: §4 deploy-ban (×3, incl. "the final phase"), §7 risk
> ("optional Phase 10"), the line-4 status line (dropped "next: Phase 8", added
> the renumber note + Phase 9-in-flight pointer), and the post-8a entry
> ("run between 8b and **Phase 9**" — J's chronology call, not a literal "Phase 10").
> Left untouched: `Phase 8a`/`8b` and the historical "Phases 6–10 added
> 2026-07-07" note. Block bodies byte-identical bar the heading numbers.
> J confirmed the diff. Independently verified — `git diff` + `grep` sweep and an
> `executor` second-opinion scan, both PASS; `PLAN.md` was the only file changed.
> Cross-doc staleness deferred per J (see §5). Committed as the M0 closing commit
> alongside this guide.

**M1 — Design exploration → selection.** Deliverable: an interactive Artifact
presenting **2–3 complete identity options**, each specifying **name, logo
concept, palette (all `:root` hexes), typography (display + body), and tile-art
restyle direction**. The `79b152` violet/lime look is folded in as one candidate;
the other 1–2 are genuinely distinct directions (not tints of the same). Present
enough of the real UI (header, hero, a tile row, a chip) per option that J can
judge it. **No app code changes in M1.**
*Checkpoint M1: J selects one option (or a mix). Write the concrete choices into
§1 "Chosen identity", and record any font-download instructions J will action in
M2. Commit `docs(phase9): record selected identity ⟨name⟩` (guide-only change).
STOP — do not start implementing until J confirms the recorded selection.*

**M2 — Self-host fonts, remove remote `@import`.** With the fonts now known:
STOP and give J exact download instructions (family, weights, latin subset,
`woff2`, target `public/fonts/…`) per §0.5. Once J has placed the files: add
`@font-face` blocks (`font-display: swap`) and point `--font-display` / the base
`font-family` at them in `theme.css`; **delete** the `fonts.googleapis.com`
`@import` (`theme.css:3`). Add `public/fonts/LICENSES.md` (J-confirmed).
*Checkpoint M2: J confirms (a) fonts render, (b) DevTools Network shows **zero**
requests to any font CDN with cache disabled, (c) reported font payload vs §0.3.
`npm run check` green. Commit `feat(shell): self-host ⟨fonts⟩, drop remote font import`.*

**M3 — Apply identity to the in-app UI (header, hero, catalogue, overlay/stage
chrome).** Finalize palette + type in `theme.css`; implement the chosen **logo**
(`.shell-logo`) and, if renamed, the header text (`main.ts`); restyle tiles per
the chosen tile-art direction (`catalogue.ts` `.tile-art` / `.tile-meta`);
harmonize overlay + stage chrome colors (CSS-first). **Fix the duplicate `<h1>`
(§4):** exactly one `<h1>` on the home route — demote the hero title to `<h2>`
(or restructure so the hero title is the sole page `<h1>` and the shell wordmark
is not an `<h1>`), keeping a valid heading order with the existing "Browse by
genre" `<h2>`. If any overlay text/markup changes, update `tests/overlay.test.ts`
to match the new truth (do not weaken the `Best: 42` assertion — keep it
accurate).
*Checkpoint M3: J plays through all five games from the catalogue; verifies
heading order / focus ring / reduced-motion still hold and the identity reads
consistently in-app. `npm run check` green. Commit `feat(shell): apply ⟨name⟩
identity to catalogue, hero & chrome`.*

**M4 — Brand the document shell: favicon, metadata, README.** Redraw
`public/favicon.svg` to the chosen logo/palette; update `index.html` `<title>`
and `theme-color` (to the new `--bg`) and the meta description if the name
changed; update `README.md` h1 + intro to the new name/identity. These are the
elements that drifted after `79b152` — this milestone exists to stop that drift.
*Checkpoint M4: J confirms the browser-tab title + favicon + theme-color match
the new identity and the README reads correctly. `npm run check` green. Commit
`feat(brand): favicon, metadata & README for ⟨name⟩`.*

**M5 — Final gate.** `npm run check` green; J runs **Lighthouse (mobile)** and
confirms **Perf ≥ 95, A11y 100**; full regression play of all five games; verify
`git diff` outside §0.1 scope is empty; write back this doc's markers, §4 sharp
edges, and §5; mirror the Definition of Done (§6) at the PR.
*Checkpoint M5: all gates green + Lighthouse confirmed. Open the PR to `main`
(merge commit, per PLAN.md §4). PR merges only with CI green at a J-approved
checkpoint.*

## 3. Checkpoint report format (mandatory at every STOP)

1. `npm run check` result (typecheck + lint + test) — run it **last**, after all
   writes (N/A for M0/M1 which touch no app code; say so).
2. Budget numbers vs §0.3 — font payload (M2+), and at M5 the Lighthouse Perf/A11y
   figures J reports.
3. Changed files, one line each. Verify by **re-reading the files** (including
   tails), not `git diff` alone.
4. Deviations from this guide, each justified — or "none". Undisclosed deviations
   fail the checkpoint.
5. What J should specifically look at (e.g. M2: Network tab has no font-CDN call;
   M3: only one `<h1>`; M4: tab title + favicon).
Then STOP. No commits, pushes, or installs — J runs those.

## 4. Known sharp edges (do not rediscover)

*WRITE-BACK RULE: new edges learned mid-phase are appended here in that
milestone's closing commit — this section accumulates.*

- **Remote font `@import` is render-blocking** (`theme.css:3`, added by
  `79b152`): it delays first paint and adds a third-party dependency → hurts the
  Perf gate and breaks offline. Fix = self-host `woff2` + `@font-face`
  (`font-display: swap`) and remove the `@import` entirely (M2). `swap` avoids
  FOIT and the CLS that would dent Perf.
- **Duplicate `<h1>` on the home route** (`79b152`): `renderHomeHeader()` emits
  `<h1 class="shell-title">` (`main.ts:~90`) **and** `renderHero()` emits
  `<h1 class="hero-title">` (`hero.ts`). Two `<h1>`s + heading-order break the
  A11y gate. Fix in M3 — one `<h1>` per page, valid order with the existing
  `<h2>` "Browse by genre".
- **Favicon / `theme-color` / `<title>` drift silently.** `79b152` moved the
  palette to violet/lime but left `public/favicon.svg` (`#0d0e12` blue/green),
  `index.html` `theme-color` (`#0d0e12`), and the `<title>` on the old identity.
  M4 exists precisely to close this — don't forget any of the four.
- **`overlay.test.ts` asserts the literal `Best: 42`** (and `Best: 7`). If M3
  changes overlay-bar text/markup, update the test to the new truth; never
  weaken it just to stay green.
- **Storage prefix is name-independent** (`gp:<gameId>:`). Renaming the portal is
  safe — do **not** add a migration or touch `storage.ts`.
- **`main.ts` already clears `view` and mounts the catalogue into a fresh child
  host** (below the hero + a "Browse by genre" `<h2>`), post-`79b152`. Preserve
  that structure; the hero renders above the catalogue.
- **`hero.ts` picks the featured game by `PRIORITY_TAGS` (`3d`, `sports`), else
  `entries[0]`.** Pure presentation, no new data source. Leave the selection
  logic alone unless the chosen identity explicitly calls for a change.

## 4b. Known non-issues / already decided (do not report or "fix")

- **Full career game not built this phase** — it is the renumbered **Phase 10**
  (optional), sequenced after Phase 9 per J. Not in scope here.
- **Real per-game thumbnail images** — decided against for Phase 9 (procedural
  tile restyle chosen). Revisit trigger: a future dedicated art pass or J's
  request; would re-open the §3 WebP ≤ 50 KB asset budget + LICENSES rows.
- **PWA / offline support** — out of scope (PLAN.md §8 assumption). Self-hosting
  fonts happens to help offline but this phase makes **no** PWA commitment.
- **`79b152`'s vibrant palette** is a *candidate*, not the decision — it competes
  in M1. Do not treat it as the locked look before J selects.

## 5. Deferred findings & approved exceptions (living, dated)

*Anything found mid-phase that is out of scope goes here with a date + target
milestone — never fixed silently. Approved exceptions to §0 frozen systems are
recorded here with the approving checkpoint.*

- **2026-07-15 (M0) — cross-doc phase-number staleness (deferred by J).** The
  renumber (career → Phase 10, Deploy → Phase 11) leaves stale references in three
  files outside M0's PLAN.md-only scope: `CLAUDE.md:17` ("before Phase 10" = the
  deploy phase → should be Phase 11); `docs/phase-7-assessment.md:10,23` ("Phase 8
  expands Striker" / "Phase 8 may create demand" = the career game → Phase 10);
  `docs/post-8a-hardening-plan.md:22,148` (vertical-aim feature "deferred to Phase
  8" = the career game → Phase 10). J's call (2026-07-15): keep M0 scoped to
  `PLAN.md`; fix these in a later doc-accuracy sweep (target: a standalone
  housekeeping commit or the Phase 9 closing doc sweep). Note `CLAUDE.md:17` is an
  operative agent rule, so it is the highest-priority of the three.

## 6. Definition of done (mirror at PR)

All M-gates passed · PLAN.md renumber complete & internally consistent (M0) ·
chosen identity applied consistently across catalogue, hero, overlay/stage
chrome, favicon, `<title>`/`theme-color`, and README · **zero runtime external
network requests** (fonts self-hosted; no font-CDN calls) · exactly one `<h1>`
per route with valid heading order · **Lighthouse (mobile) Perf ≥ 95, A11y 100**
· `npm run check` green · zero console errors · `public/fonts/LICENSES.md`
complete and J-confirmed · frozen systems byte-identical (`git diff` empty across
`src/games/**`, `src/platform/**`, and all files outside §0.1) · lifecycle/
disposal tests unchanged and green · all five games regression-played · docs
updated (this guide's markers/§4/§5; `PLAN.md` Phase 9 marked done) · PR merged to
`main` (merge commit) with CI green.

## 7. If stuck

Report: (a) what you tried, (b) the exact error, (c) your proposed fix — then
WAIT. Do not work around a blocker by touching files outside §0.1 scope,
weakening a test or lint rule, adding a dependency, or fetching an asset
autonomously (§0.5).

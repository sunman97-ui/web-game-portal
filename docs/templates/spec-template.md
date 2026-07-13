# Spec Template — Implementation Guide Standard

**Status:** Living — the master template for all phase/feature implementation guides.
**Purpose:** Every phase or feature executed by an agent gets a guide generated from
this template. To create one: give the planning agent `PLAN.md` + this file and say
"draft the implementation guide for [X] using exactly this format." The human lead
reviews, adds Sharp Edges from domain knowledge, locks it, then dispatches.

---

## [Feature/Phase Name] — Implementation Guide (Phase X)

**Status:** Living while the phase is in flight → mark Closed at the phase gate.
**Audience:** the implementing agent. Follow exactly; where this doc and your
judgement conflict, this doc wins — if it seems wrong, STOP and flag to the human
lead instead of improvising.
**Prerequisite reading:** `PLAN.md` (global architecture + locked decisions),
`[docs/relevant-context].md`.

## 0. Hard constraints (the blast radius)

1. **Permitted scope:** touch ONLY `[dirs/files]`. Allowed exceptions: `[e.g.
   package.json for an approved dep; docs files named at checkpoints]`. No
   refactoring outside scope, however tempting.
2. **Frozen systems:** `[what MUST NOT change — behavior byte-identical]`.
   Exceptions require an explicit checkpoint approval, recorded in §5.
3. **Budget:** `[size/perf gate, e.g. ≤ N MB compressed]` — verify and report at
   every checkpoint.
4. **Lifecycle:** cleanup/`destroy()` extends, never shrinks. New disposables this
   phase: `[list]`. Extend the relevant lifecycle tests for each.
5. **No autonomous asset/binary fetching.** The human lead downloads all assets.
   When one is needed: STOP, give exact instructions (what, source, settings,
   target path).
6. **Human-only facts.** Asset provenance, licensing, and anything that happened
   outside the repo require explicit human confirmation — never infer or
   paraphrase them into records. `LICENSES.md` entries need the lead's sign-off.

## 1. Fixed decisions (no re-litigating)

- **Format & tooling:** `[formats, loaders, no-new-deps rule]`.
- **Module ownership:** `[which module owns what; what stays out of it]`.
- **Conventions:** `[data flow, naming, patterns that bind]`.
- **Licensing:** every third-party or generated asset gets a `LICENSES.md` row
  (source, license, date) before its commit — subject to §0.6.

## 2. Milestones — STOP at each checkpoint

*Derive milestones from the work (any number; name them for what they deliver —
do not force a fixed skeleton). Each ends in a STOP; never batch milestones.
Checkpoint markers (✅ + date + as-built summary) are updated IN the closing
commit for that milestone, not after.*

**M0 — [name].** Deliverable: `[...]`.
*Checkpoint M0: [what the human verifies — review/playtest/measure]. Commit `[msg]`.*

**M1 — [name].** Deliverable: `[...]`.
*Checkpoint M1: [...]*

[...]

**Mn — final gate.** `[checks]` + Definition of Done (§6) mirrored at PR.

## 3. Checkpoint report format (mandatory at every STOP)

1. Verification command result (`npm run check` or equivalent) — run it last,
   after all writes.
2. Budget numbers vs the §0 gate.
3. Changed files with a one-line reason each. Verify by **re-reading the files**
   (including tails), not by `git diff` output alone — tool output can be stale.
4. Deviations from this guide, each with justification — or "none". Undisclosed
   deviations found in review fail the checkpoint.
5. Anything the human should specifically look at during verification.
Then STOP. No commits, pushes, or installs — the human lead runs those.

## 4. Known sharp edges (do not rediscover)

*Quirks, dependency gotchas, and framework rules that have already cost time.
WRITE-BACK RULE: new edges learned mid-phase are added here as part of the
milestone's closing commit — this section accumulates; that is its value.*

- **[Quirk]:** `[symptom → cause → the exact fix or rule]`.

## 4b. Known non-issues / already decided (do not report or "fix")

*Findings already logged elsewhere and decisions already closed, with pointers.
Prevents re-discovery noise and re-litigation of settled trade-offs.*

- `[item]` — logged in `[punch list / doc]`, deferred to `[milestone]`.
- `[rejected approach]` — decided against in `[doc]`; revisit trigger: `[event]`.

## 5. Deferred findings & approved exceptions (living, dated)

*Anything found mid-phase that is out of scope goes here with a date and target
milestone — never fixed silently, never left only in chat. Approved exceptions
to §0 frozen systems are recorded here with the approving checkpoint.*

## 6. Definition of done (mirror at PR)

All M-gates passed · frozen systems byte-identical (diffs empty outside scope) ·
lifecycle tests green incl. new fakes · budget met · zero console errors ·
`LICENSES.md` complete and human-confirmed · docs updated (markers, sharp edges,
§5) · [project-specific gates].

## 7. If stuck

Report: (a) what you tried, (b) the exact error, (c) your proposed fix — then
WAIT. Do not work around a blocker by touching files outside scope, weakening a
test or lint rule, or adding a dependency.

# AGENTS.md

these are not strict rules, use best.

## style

- use a single tab indentation. LF end.
- use const $ = id => document.getElementById(id);
- avoid deep nesting of braces { } and long if-else; flatten with early returns, helper functions, or flat data tables.
- avoid duplication of code.
- avoid allocations in the hot path (per-frame loop, sim, render): no new {}, [], object literals, closures, or string concat in the frame loop; reuse preallocated buffers / typed arrays / scratch objects; allocate once at setup, mutate in place per frame.
- comments say why and decisions only. what-code-does belongs in names.
- 0-2 comments per function is normal. 3+ usually means names or structure are wrong — rename or restructure, don't comment.
- no banners, no commented-out code, no TODOs in code — that goes to plan or findings instead.

good:
	// 2x step: halves samples, still >60fps (plan 0.3, log 11-02)
not good:
	// increment i
	// loop over items

- no legacy support, no old versions, no outdated browsers, no leftovers and no over protecting from unreal edge cases. we need clean architecture.

good:
obj.action(obj.data)
obj.data.action()

not good:
getObj().data().action()

## runtime

- file:// friendly, classic <script> tags, no modules, no build.
- guard module.exports so files also run under node; guard browser boot with `typeof document` so the node loader can run the same files.
- no internet links: vendor any lib as a local js file.

## architecture

- index.html defines script load order. plain top-level globals, no per-file IIFE, no modules.
- one composer file owns root, $, shared objects and the boot tail. it implements nothing.
- feature files own their state and DOM refs. never reach into another file's internals.
- shared code gets a named owner. no junk drawers: no state.js, utils.js, misc.js, common.js.
- no definition-time cross-file reads: other files' code is called from inside functions only.
- top-level names must not collide with index.html ids (window[id] binding). check before adding any global. on collision: rename the newer binding; collision patterns -> findings.

## files

- every source file starts with a 1-2 line header:
	// owns: input handling and rebinding
	// edit for: key maps, bind changes
- relevance is decided from head -12. never read a full file just to learn what it is.

- keep this map updated when ownership changes:
	config.js — owns parameters. edit for defaults.
	torus.js — owns wrap/near-copy/intersection geometry. edit for toroidal math.
	graph.js — owns nodes/segments topology: add/split/merge/subdivide/relax/remove. edit for graph ops.
	gravity.js — owns gravity vector and virtual elevation drop. edit for direction/inclination.
	heightmap.js — owns tileable noise heightfield, its gradient and the cached tile image. edit for octaves, palette, grid resolution.
	sim.js — owns fixed-step hydraulic phases, injection, conservation counters. edit for physics.
	scenes.js — owns empty/Test A/Test B/Test C/Test D/Test E construction, save/load. edit for scenes.
	render.js — owns canvas drawing and screen<->world transform. edit for tiles/particles/fill.
	ui.js — owns DOM controls, gravity widget, tooltips, diagnostics. edit for panel text/bindings.
	input.js — owns pointer drawing/selection/wheel. edit for mouse maps/spacing.
	main.js — owns $, boot tail only. edit for boot wiring.
	experiments/test.js — node assertions; loader derives scripts from index.html, one VM context.
experiments/bench.js — node-vs-segment timing; fixed-key metrics, optional step count argument.
- new code goes to its owner, never appended "because the file is already there". no owner exists -> new file + header + map entry.
- Keep files under ~600 lines where practical. Go beyond that only with a reason
- moves are pure moves: contiguous ranges, snap to enclosing declarations, no behavior change.
- refactor or dedup mixed into a move = defect. separate plan, record the idea as a finding.

- findings-pitfalls-skills.md — pitfalls and reusable good ways for LLM agents. write it when a good way is found.
- archive/ — implemented plans, worklogs.

## plans

- plan*.md is NOT the implementation log. final plan = standalone design artifact, written as if implemented today: no references to chat, to what was tried, or to what was done. usable for a fork or reimplementation.
- plan numbers (0.1, gui.1) identify subjects, not version or execution order. ok to continue old numbers by subject and implement in any useful order.
- drafts (0.1.x-draft.md) — human thoughts about goals and design. user prompts may be stored as drafts to keep a reference of the global task.
- active plans live at repo root (`plan-*.md`); on completion move to `archive/` beside their worklog.

## worklogs

- worklog = index + evidence, not a diary. it has two future readers: the agent bisecting a regression into this change, and whoever forks or reimplements.
- worklog is named after its plan: archive/0.1.0-plan.md -> archive/0.1.0-worklog.md.
- entry <= 15 lines:
	plan id
	changed: file + nature (move/feature/fix), one line each
	validation: what ran, result, key numbers
	decisions and why — the only part anyone rereads
	pitfalls: one line here, full note in findings
	next step suggestion
- never record: plan restatement, attempt narrative, code walkthrough. git already has the diff.
- placement of process text:
	archive/ — how it was done
	findings — reusable lessons
	README — how to run only, <=10 lines, changes only when run instructions change
	in-game help / tooltips — written as if the product shipped today
- dev-process text anywhere else (README, in-game help, UI, tooltips) = defect.
- "we added a button to sum a and b" never exists outside archive/.

## experiments

- experiments/ — node measurement scripts.
- logs are machine format: fixed keys, fixed units, one line per metric.
	fps_pre=58 fps_post=61 step=2x plan=0.3
	a log a human must parse is a defect.
- comparison = a ~15-line node script: diff two logs by key, flag |delta| > 5%. conclusion (1 sentence + numbers) -> findings, raw stays in logs.
- keep only runs that produced a decision. prune the rest when the plan closes.

## Validation

Scope = blast radius of the change. Never "run everything to be safe".

| Level | What | When | Cost |
|---|---|---|---|
| L0 | `node --check` on changed scripts | Every edit batch | Seconds |
| L1 | Targeted smoke of the touched area (e.g. `dom_smoke`) | After a behavior change or a code move | Short |
| L2 | Full suite + manual pass list | Plan completion, handoff, or shared/boot files touched | Long |

- Leaf file touched: run L1 at most.
- Shared or boot file touched (`index.html`, script load order, global namespace, composer, event bus): run L2.
- A previous stage's validation still stands until something it covers changes. Do not rerun to feel safe.
- Batch checks at checkpoints. Never run per file inside one move. Running the full suite is wasted CPU.
- Manual pass list (look, sound, feel, interaction) lives in the plan.
- this repo: L0 = `node --check` on changed scripts; L1/L2 = `node experiments/test.js`.
- commit must be logical change that passes L0 and L1 on its own (keeps `git bisect` reliable).

## workflow

- start work with review of the previous task: it was done by another agent and you can find a better way or real issues.
- fix in place, one line in your own worklog. no test reruns: previous stage already validated it, rerun only your fix itself.
- review next step plan. improve it if have a concrete reason, then implement.
- write `archive/*-worklog.md`
- separate planning from implementation: commit plans and drafts to github separate from implementation and worklogs. no PR, push to gh.

after commit:
- if user can visually inspect: ask is change looks as expected
- suggest continue work or stop

if user select or ask to stop: end the job with a next step suggestion (prompt to next agent).

## sandbox

- git push returns "Invalid username or token" is ok, no need to investigate or report - i will apply manually

## current workstream

[rewritten each phase, never accumulated. only constraints that matter right now. delete lines that stopped mattering.]

no active plan: 0.4-0.7 closed and archived, browser passes done (zoom, pressure, heightmap ok).
heightmap detail is intentionally coarse (HM_OCTAVES 3, finest lattice 16x16 at hmScale 160); change it only on request.

if something is not clear or you have better idea than draft - ask user with few variants, do not guess what user mean.


## housekeeping

- this file is editable law: a rule that produced a bad outcome gets fixed in place, never worked around.
- prune dead rules when a plan closes.

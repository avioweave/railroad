# Catalog breadth audit (2027-01-01)

## Premise check

The brief for this audit assumed the repo "may only have the single Crooked Run bridge data point Lewis
traced." That premise does not match the repo: there is no "Crooked Run" reference anywhere in the codebase,
history or docs, and the library already ships real variety in every category asked about. `git log` shows
v0.1.0 (commits `6c175b0`..`053b600`) already landed track, turnouts, bridges, trestles, signals, crossing
gear, buildings and rolling stock with 28 passing unit tests and a 24-view headless browser check before this
audit started. Before assuming a catalog is thin, clone fresh and read the actual source and tests — a stale
or secondhand "single data point" framing can be wrong by a wide margin.

## What's already there (verified by reading the source, not by reading the README)

| category | variety found |
|---|---|
| Rail sections | `136RE`, `115RE`, `90ASCE` (`src/constants.js`, `docs/ACCURACY.md`) |
| Ties | wood, concrete, plus a separate closer-spaced open-deck bridge tie |
| Track usage | active / light / disused, each with its own rust, weeds, fouling, missing-tie and skew profile |
| Bridges (`src/bridge.js`) | deck girder, through truss, concrete box, **plus** timber and steel trestle (`src/trestle.js`) — 5 real structure types, not 1 |
| Signals (`src/signals.js`) | color-light, searchlight, dwarf heads; mast, cantilever, signal-bridge mounts; 10 named aspects (GCOR/NORAC style) |
| Crossing gear (`src/crossing.js`) | crossbuck + tracks plaque, flashers, bell, gate arms with lights, full MUTCD-8 timing |
| Buildings (`src/structures.js`) | depot, yard tower, section shed, signal bungalow, whistle post, milepost |
| Rolling stock (`src/rolling.js`) | 2 locomotive models + 10 car types (boxcar, hopper, covered hopper, tank, flat, gondola, centerbeam, double-stack, caboose, coach) |

All of this is backed by 28 passing `node --test` unit tests and cited dimensions in `docs/ACCURACY.md`.

## Real gap found and fixed

Despite the library supporting 5 bridge structure types and 3 rail sections, **the live demo
(`docs/index.html` + `docs/demo.js`) only ever exercised 2 of the 5 bridge types (timber/steel trestle) and
never varied the rail section at all** (`buildTrack()` was called without a `rail` option, so every run used
the 136RE default). The other three structures (`deck-girder`, `through-truss`, `concrete-box`) and the two
non-default rail sections (`115RE`, `90ASCE`) were real, tested library features that nobody could ever see
running live. This is the genuine "bridge types beyond the one traced example" and "rail variety" gap the
audit was asked to check for — it just wasn't where the brief expected it (not a catalog data gap, a
demo-exposure gap).

Fixed in this commit:
- `docs/index.html`: the "Trestle" picker is now "Bridge" with 5 choices (timber trestle, steel trestle, deck
  girder, through truss, concrete box); added a "Rail" picker (136RE / 115RE / 90 lb ASCE).
- `docs/demo.js`: a `BRIDGE` table maps each choice to its `buildBridge()`/`createTrestle()` structure plus a
  real-scale valley depth and span length (trestles cross a deep valley; a deck girder or concrete box is a
  shallow creek crossing with short spans; a through truss spans a river with a longer main span) instead of
  hardcoding only the two trestle kinds. `rail: S.rail` is now passed to `buildTrack()`. Both are wired into
  the rebuild/URL-hash/UI-sync lists alongside the existing controls.
- `test/browser-demo.mjs`: added 8 new headless screenshots (`08b`-`08g`) covering all three newly-exposed
  bridge types and all three rail sections, verified non-blank with no console errors.

Verified live: `npm test` (28/28 pass, unchanged), then a local `python3 -m http.server` + the repo's own
Playwright-based `test/browser-demo.mjs` full run — 30/30 views render non-blank with zero console errors,
including the three new bridge types and three rail sections. Screenshots of the new through-truss and
concrete-box views were inspected directly and show real, undistorted geometry (truss panels and diagonal
bracing; pier columns under a girder deck), not placeholder boxes. Also confirmed against the live
`https://avioweave.github.io/railroad/` Pages deployment after pushing.

## Genuine gaps NOT fixed here (need a real asset or a real design decision, not busywork)

These are real, honestly-scoped gaps — left alone rather than faked with a slapped-together placeholder:

- **Diamonds / double slips / spring switches**, **engine house + turntable**, **movable bridge**, **water
  tank**, **tunnels**, **road-over-rail and rail-under-road grade separations**, **steam locomotive + tender**,
  **more rolling stock** (autoracks, coil cars, reefers, bi-level coaches) — all already tracked honestly in
  the README roadmap and as Lewis's own filed issues (#2, #3, #5, #6, #7, #10, #12, #13, #14, #15, #17-#19).
  Each is a genuinely new geometry-building module, not a config tweak; building one well (researching real
  dimensions, writing the parametric builder, adding unit tests and demo wiring) is its own task, not
  something to improvise inside a breadth audit.
- **Superelevation (cant) on curves** — also on the roadmap (no code currently reads curvature to bank the
  track); a real change to the rail/tie placement math, not a catalog addition.
- **Ballast texture realism** (roadmap issue #16: "less pattern-y, softer edges") — a procedural-texture
  authoring task, not a missing catalog entry; the current ballast texture genuinely exists and renders, it
  just doesn't yet look as soft/irregular as Lewis wants.

None of these were faked with a cosmetic stand-in; they stay as explicit, named gaps.

## Re-audit (2027-01-01, org-wide signs/caverns/railroad/parks cross-audit)

Re-verified the breadth-audit findings above are still accurate (28/28 unit tests pass, the 30-view
browser check above still renders clean) and checked two things not covered by that earlier pass:

1. **Live Pages demo** loaded in a real browser with injected error hooks: zero console errors.
2. **Bug found and fixed**: `package.json`'s `test:browser` script `require()`s `playwright`
   directly, but `devDependencies` only listed `three` — `playwright` was never declared. A fresh
   `npm install` on any new clone left the README-documented `npm run test:browser` command
   failing with `Cannot find module 'playwright'`, even though the unit suite (`npm test`, which
   doesn't touch Playwright) passed cleanly and gave no hint anything was wrong. Fixed by adding
   `"playwright": "^1.66.1"` to `devDependencies`. Verified with a completely fresh clone (no local
   cache reuse): `npm install` now pulls `playwright` automatically, and `npm run test:browser`
   reruns clean — all 30 views, 0 console errors.
3. **Signs-catalog cross-check**: this repo does not import `@avioweave/signs`. Its own
   `src/structures.js` builds whistle-post/milepost/signal-mast signage independently. See
   `avioweave/signs`' own `AUDIT.md` for the full cross-repo finding (the signs catalog is
   currently an orphan library nothing in the org calls into yet) — flagged there for Lewis's
   decision, not treated as a bug in this repo.

No other bugs found in this pass.

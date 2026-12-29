# AvioWeave Railroad API

Status: **v0.1.0**. The functions below are the public API; anything not listed here (files under
`src/` that are not re-exported from `src/index.js`) is internal and can change in any release. Additions are
non-breaking; a rename or a changed default bumps the minor version while we are below 1.0 and is listed in the
release notes.

```js
import * as THREE from 'three';
import { buildTrack, railGraph, trackPath, createSignal, createCrossing, createTrestle, createConsist } from '@avioweave/railroad';
```

The library needs only `three` (peer dependency, tested with r170 and r187). It draws every texture in code
(no image downloads), reads no globals at import time and never edits `THREE.ShaderChunk`.

## Conventions

- **Units** are meters, seconds and radians. **Axes** are three.js world axes: `x` east, `y` up, `z` south
  (`z = -north`). `pathFromEN()` converts east/north/up triples.
- **Path height**: a track path's `y` is the *formation level*, 0.43 m below the top of rail (`TRACK.railTop`). Give
  a path the ground (or bridge deck) height and the ballast, ties and rails are built on top of it. Rolling stock
  has `y = 0` at the top of rail, so a car sits at `path.y + TRACK.railTop`.
- **Seeds** are 32-bit integers. Anything placed in the world derives its randomness from
  `seedFromLocation(x, z, cell, salt)` (the same hash as `@avioweave/surfaces`), so a spot looks the same on every
  visit whatever order chunks load in. Pass `seed` to vary a whole layer.
- **Quality and distance tiers** follow `@avioweave/surfaces`: one knob `quality: 'low' | 'medium' | 'high'`, three
  tiers *near* (someone walking or riding: instanced ties, tie plates, rail profile), *mid* (low flight: merged
  strip, ties as a texture band, flat rails) and *far* (altitude: a flat colored ribbon). `TRACK_QUALITY[q].tier`
  holds the switch distances.
- **Usage** matches avioweave/terrain's edge `usage`: `active` (clean ballast, shiny railhead), `light` (some rust,
  weeds at the shoulders), `disused` (rusty railhead, weeds through the ballast, sunken, skewed and missing ties),
  `unknown` (drawn as `active`).
- Every builder returns plain three.js objects (`THREE.Group` / `THREE.Mesh`), merged per material so draw calls stay
  low. Builders never add lights to the scene; lamps are emissive meshes or sprites (`LightRig`).
- `dispose()` on a returned object frees what it built; shared geometries and materials stay cached.

## Paths

### `trackPath(points, opts?) -> TrackPath`

A track centerline from a plain polyline. `points` are `[x, y, z]` arrays or `{x, y, z}` objects (y = formation
level). `opts.spline`: `'catmull'` (centripetal Catmull-Rom, the terrain graph's rule; default) or `'linear'`;
`opts.step` resampling step (default 2 m).

`TrackPath` members: `length`; `at(s)` -> `{ x, y, z, tx, tz, nx, nz, grade, s }` (unit horizontal tangent
`tx, tz` and left normal `nx, nz`); `nearest(x, z)` -> `{ s, d }`; `points(step)`; `slice(s0, s1)` -> TrackPath;
`offset(d)` -> a parallel TrackPath `d` m to the left.

### `pathFromEN(points, opts?) -> TrackPath`

Same, from `[east, north, up]` triples (the sim's and terrain's projected coordinates).

### `railGraph(doc, opts?) -> RailGraph`

Reads a track graph:
- avioweave/terrain map-package layer `rail/graph.json` (format 1, WGS84 lon/lat: see terrain's
  `docs/FORMAT-rail.md`). `opts.project(lon, lat) -> [x, z]` places it (default: a local equirectangular projection
  around the graph's center) and `opts.height(x, z) -> y` gives the formation level (default 0).
- the sim's projected `railnet.json` (nodes `{id: [e, n, h]}`, edges with `pts: [[e, n, h], ...]`).

`RailGraph`: `nodes` (Map id -> `{ id, x, y, z, kind }`), `edges` (Map id -> `{ id, a, b, path, type, usage, bridge,
review }`), `switches` (`[{ node, trunk, legs: [straight, diverging], side, number }]`), `diamonds`, `ends`,
`bridges`, `crossings`, `yards`. `opts.includeReview` keeps unconfirmed detected track (default false). Edge `usage` is read from `activity` (the
sim's railnet.json) or `usage` when it holds an activity level (terrain).

### `routeThrough(graph, startEdge, fromNode, lining?) -> { path, edges }`

The route a train takes from `startEdge` leaving `fromNode`, following `lining(node)` (0 straight leg, 1 diverging)
at facing switches and the trunk at trailing ones, as one TrackPath.

## Track

### `buildTrack(graphOrPath, opts?) -> TrackLayer`

Builds track for a `RailGraph`, a `TrackPath`, or a plain polyline (converted with `trackPath`). Options:

| option | default | what |
|---|---|---|
| `quality` | `'medium'` | tier distances and texture sizes |
| `seed` | `0` | varies wear, tie colors and weeds for the whole layer |
| `usage` | `'active'` | for a single path; graph edges use their own `usage` |
| `ties` | `'wood'` | `'wood'` or `'concrete'` (graph: `'auto'` = concrete on main track, wood elsewhere) |
| `rail` | `'136RE'` | rail section (`RAIL_SECTIONS`: `'136RE'`, `'115RE'`, `'90ASCE'`) |
| `jointed` | by usage | bolted joints every 39 ft (11.89 m) instead of welded rail |
| `ground(x, z)` | none | ground height for the ballast toe (no function = toe 0.6 m below formation) |
| `radius` | `1800` | streaming radius around the camera, meters |
| `chunk` | `96` | chunk length, meters |
| `bridges` | `true` | graph bridges as open-deck girder / truss / box / trestle structures |
| `switches`, `bumpers` | `true` | turnout geometry with moving points and switch stands; bumping posts at track ends |
| `season` | `{ snow: 0, leaves: 0 }` | 0-1 cover of snow / leaf litter on the ballast |

`TrackLayer`: `group`; `update(cameraOrXZ)` streams chunks and switches tiers (call per frame or when the camera
moved a few meters); `setSwitch(node, leg)` lines a switch (0 straight, 1 diverging) and `animate(dt)` moves the
points (about 4 s for a full throw); `switchState(node)`; `stats()` -> `{ chunks, near, mid, far, ties, drawCalls }`;
`dispose()`.

### `buildTrackPiece(path, s0, s1, opts?) -> THREE.Group`

One chunk of track at one tier (`opts.tier: 'near' | 'mid' | 'far'`), for hosts that stream on their own.

### `createTurnout(opts?) -> { group, layer, graph, path, diverging, setPoints(f) }`

A stand-alone turnout on a straight approach: `number` (frog number, default 10), `side` (`'L'`/`'R'`), `ties`,
`usage`. `path` / `diverging` are the two TrackPaths through it. `createCrossover(opts)` joins two parallel tracks
(`spacing` default 4.27 m = 14 ft).

### `createYardLadder(opts?) -> { group, layer, graph }`

A lead track, a ladder at the frog angle and `tracks` parallel yard tracks (15 ft apart) ending at bumping posts.
`turnoutGraph`, `crossoverGraph` and `yardLadderGraph` return just the RailGraph (no geometry) for hosts that build
one TrackLayer over several pieces; `graphFrom(nodes, edges, switches)` makes a RailGraph from plain objects.

### `createBumper(opts?)`, `createDerail(opts?)`

Bumping post (steel frame, red target) and a hinged-block derail with its sign, at the origin facing -z.

## Structures

All structures stand at the origin, track along the z axis, the "field side" on +x, unless noted.

### `createSignal({ type, heads, aspect, mount, tracks }) -> Signal`

- `type`: `'color-light'` (default, one lamp per color), `'searchlight'` (one lamp per head changing color),
  `'dwarf'` (low, at the ground).
- `heads`: 1-3 heads stacked on the mast.
- `mount`: `'mast'` (default), `'cantilever'` (over one track), `'bridge'` (signal bridge over `tracks` tracks).
- `aspect`: a name from `SIGNAL_ASPECTS` (`clear`, `approach`, `stop`, `restricting`, `approach-medium`,
  `medium-clear`, `advance-approach`, `diverging-clear`, `diverging-approach`, `dark`) or an array of colors per
  head (`['green', 'red']`; colors: `red`, `yellow`, `green`, `lunar`, `dark`, `flash-yellow`, ...).

`Signal`: `group`; `setAspect(aspect)`; `aspect`; `update(t)` (flashing aspects); `heads` (the lens meshes).

### `createCrossing({ gates, lights, tracks, roadWidth, clearance, bell }) -> Crossing`

Highway-rail grade crossing gear for one road crossing: crossbucks (MUTCD R15-1) with the number-of-tracks plate,
flashing light pairs, gate arms with their lights and a bell, on the right-hand side of both road approaches (the
road crosses square to the track along x; skewed roads and cantilevers are on the roadmap).
`Crossing`: `group`; `setActive(on)`; `update(dt, t)` (flashers alternate about 45 times a minute; gates start down
after the warning time and take about 10 s); `gateAngle` (0 down - 1 up); `state` (`'idle' | 'warning' | 'down' |
'rising'`); hooks `onGateDown` / `onGateUp`.

### Signs and buildings

`createWhistlePost({ style })` (`'W'` or `'X'`), `createMilepost({ mile })`, `createShed(opts)`,
`createDepot(opts)` (small station / depot with a low platform, 8 in above the top of rail), `createYardTower(opts)`
(two-story yard office / tower), `createBungalow(opts)` (signal / relay house). Each takes `seed` for color and
`offset` for its distance from the track centerline.

### `createTrestle(path, heightFn, opts?) -> Trestle`

A trestle following any TrackPath, straight or curved: bents square to the track at `bentSpacing` (timber: 4.5 m,
steel: towers + girder spans), height from `heightFn(x, z)` (ground) to the path's formation level, battered
posts, caps, stringers chorded between bents, sway and longitudinal bracing on tall bents, guard timbers.
`opts.kind`: `'timber'` (default) or `'steel'`; `opts.from` / `opts.to` arc-length range; `opts.seed`.
`Trestle`: `group`; `bents` (`[{ s, x, y, z, ground, height }]`).

### `buildBridge(path, info, heightFn) -> THREE.Group`

The graph bridge builder (deck girder, through truss, concrete box, trestle) used for terrain graph bridges.

## Rolling stock

Units face -z (A end forward), `y = 0` at the top of rail, centered between the truck centers. `userData`:
`{ kind, len, truckC, trucks, couplerHeight, number, road, lamps }`: `len` is the length over the coupler faces minus
`COUPLER.gap` (1 m), so units placed `len + COUPLER.gap` apart couple up; `truckC` is half the truck-center
distance; `lamps` holds lamp positions (headlight, ditch lights, caboose markers) for `LightRig`. Cars of one type share geometry; paint, number, weathering and graffiti come from `seed`.

- `createLocomotive({ model, number, paint, seed })`: `model` `'road-switcher'` (4-axle, default) or `'road-6'`
  (6-axle wide cab).
- `createCar(type, { seed, number, road, weathering, graffiti, load })`: `boxcar`, `hopper`, `covered-hopper`,
  `tank`, `flatcar`, `gondola`, `caboose`, `coach`, `centerbeam`, `intermodal`.
- `createUnit(type, opts)`: either of the above by type name.
- `createConsist(spec, opts?) -> Consist`: `spec` is a string (`'road-switcher*2, boxcar*3, hopper, caboose'`) or an
  array of `{ type, count, ...opts }`. `Consist`: `cars`, `group`, `length`, `place(path, s, dir)` (puts each unit
  by its two truck centers on the path, ~1 m between coupler faces, turns trucks and wheelsets), `dispose()`.
- `placeConsist(cars, path, s, dir, odometer)`: the same for any array of units.

### Lamps

`locomotiveLights(loco, { ditch })` and `endOfTrainLight(car)` set up the usual lamps; `LightRig(parent)` adds glow sprites that stay visible far away (`add(name, { pos, color, size, minPx, pattern,
cone, sector })`, `update(t, camera, viewHeight)`); `LIGHT_PATTERNS` (`steady`, `alt1`/`alt2` crossing flashers,
`ditch`, `eot`, ...).

## Constants

`TRACK` (gauge, rail top, rail offset, FRA gauge limits and tie counts), `RAIL_SECTIONS`, `TIE_TYPES`, `TURNOUTS`,
`CLEARANCE`, `COUPLER`, `ROLLING_STOCK` (dimensions per type), `CROSSING`, `HORN`, `TRACK_QUALITY`, `USAGE`,
`SIGNAL_ASPECTS`. Every number cites its public source in
[ACCURACY.md](ACCURACY.md).

## For the sim and terrain helpers

- Signal and crossing **data** (placement, aspects from a block model, FRA crossing ids) lives in avioweave/terrain;
  the sim turns each record into `createSignal()` / `createCrossing()` and drives `setAspect()` / `setActive()`.
- The sim vendors this library under `web/vendor/avioweave-railroad/` (VERSION.md names the source commit) and keeps
  only its own streaming glue (`web/js/rail/`).

<a href="https://avioweave.github.io/"><img src="https://avioweave.github.io/brand/avioweave-icon-rounded.svg" width="32" alt="AvioWeave"></a>

# AvioWeave Railroad

<img src="icon.svg" width="72" height="72" alt="icon" align="right">


[![AvioWeave Railroad: tracks, trestles and trains. A yellow diesel locomotive leads a freight train of boxcars across a steel trestle over a river gorge at sunset.](docs/social-preview-640.jpg)](docs/social-preview.jpg)

![A freight train of tank cars, covered hoppers and boxcars with graffiti crosses a long timber trestle over a dry valley.](docs/screenshots/hero.jpg)

Procedural railroad models for three.js, all in one place: track (ballast, ties, rails, joints) that looks active,
lightly used or disused, turnouts, crossovers and yard ladders, bumping posts and derails, signals, grade crossing
gear with gates, trackside buildings, timber and steel trestles that follow a curve, and rolling stock. Dimensions
follow published North American practice (standard gauge 1435 mm, AREMA-style rail and tie sizes, FRA and MUTCD
rules); every number cites its public source in [docs/ACCURACY.md](docs/ACCURACY.md). Every texture is drawn in code:
the library downloads nothing.

AvioWeave Railroad. Part of the AvioWeave family of browser-based flight simulator projects. AvioWeave is a
collection of open-source libraries that connects physical flight simulator hardware to web browsers, enabling
cross-platform cockpit integration without manufacturer-specific desktop software. The track, bridges and trains
started in AvioWeave Sim and now live here as a library for any three.js scene; the sim draws its rail network with it.

**See the family together:** [AvioWeave Sim](https://github.com/avioweave/sim) is a browser sim where you drive and fly a real county (Warren County, Virginia). Live demo: https://avioweave.github.io/sim/
All AvioWeave libraries: https://github.com/avioweave

**Live demo:** https://avioweave.github.io/railroad/ (pick a track layout, usage, ties, season, a trestle, a signal
aspect and a train; the crossing gates come down as the train approaches).

## What's in it

| | |
|---|---|
| ![A grade crossing with flashing lights and the gate arm down while a locomotive and boxcar pass.](docs/screenshots/crossing.jpg) | ![Disused track: rusty rails, gray ties, some missing, weeds growing through dirty ballast.](docs/screenshots/disused.jpg) |
| ![A steel viaduct of braced towers and deck girders carrying a unit coal train.](docs/screenshots/steel.jpg) | ![A two-head color-light signal showing yellow over green beside a curving track.](docs/screenshots/signal.jpg) |
| ![A yard ladder leaving the main track, with a switch stand, a dwarf signal and a yard tower.](docs/screenshots/yard.jpg) | ![A passenger train at night with its headlight and ditch lights on.](docs/screenshots/night.jpg) |

- **Track** along any polyline or track graph: a ballast prism with 12 in shoulders and 2:1 slopes, wood ties
  (7 x 9 in x 8 ft 6 in at 19.5 in) or concrete ties (24 in), tie plates or clips, extruded 136RE / 115RE / 90 ASCE
  rails at standard gauge, bolted joints every 39 ft on jointed track. Three distance tiers, the same quality knob
  and the same location seed as [AvioWeave Surfaces](https://github.com/avioweave/surfaces): instanced ties near,
  a tie texture band mid, one flat ribbon far.
- **Usage** like avioweave/terrain's edge `usage`: active (clean ballast, shiny railhead), light (some rust, weeds at
  the shoulders), disused (rusty rails, fouled ballast, weeds between the rails, sunk, skewed and missing ties).
  Seasons: fall leaves and snow on the ballast and ties.
- **Turnouts** from the graph's switches: long switch ties under both tracks, moving points that follow the lining,
  a frog where the inner rails cross, guard rails, a switch stand whose target turns; crossovers, a yard ladder,
  bumping posts and derails.
- **Bridges and trestles**: deck girder, through truss and concrete box bridges (from the sim), and
  `createTrestle()` for timber pile trestles or steel viaducts along a straight or curved track, bents square to the
  track at their span spacing, heights from your terrain.
- **Signals**: color-light, searchlight and dwarf signals on a mast, a cantilever or a signal bridge, with GCOR /
  NORAC style aspects (Clear, Approach, Approach Medium, Restricting, Stop, ...), flashing aspects included.
- **Grade crossings** (MUTCD Part 8): crossbucks with the tracks plaque, 12 in flashers 30 in apart, a bell, gate
  arms with 16 in stripes and three lights, down 3 s after the flashers start, up in under 12 s, with hooks.
- **Buildings and signs**: depot with a low platform, yard tower, section shed, signal bungalow, whistle post, milepost.
- **Rolling stock**: a 4-axle road switcher (EMD GP38-2 dimensions), a 6-axle wide-cab unit, boxcar, open and covered
  hoppers, tank car, flatcar, gondola, centerbeam, double-stack well car, caboose and coach, with trucks at the right
  centers, couplers at 33.5 in, lamps, and per-car decals: cars of a type share their paint, while numbers,
  weathering and graffiti come from each car's seed. `createConsist()` places a train by its truck centers.

## Use

No build step; `three` is the only dependency (peer, r170 or newer; the demo pins r187).

```sh
npm install github:avioweave/railroad#v0.1.0 three
```

```js
import * as THREE from 'three';
import { buildTrack, createConsist, createSignal, createCrossing, trackPath, shapePoints } from '@avioweave/railroad';

const path = trackPath(shapePoints('curve', 600, 250));          // or your own [[x, y, z], ...] polyline
const track = buildTrack(path, { usage: 'light', ties: 'wood', quality: 'medium' });
scene.add(track.group);

const train = createConsist('road-switcher*2, boxcar*3, hopper*2, tank, caboose', { seed: 7 });
scene.add(train.group);

const signal = createSignal({ type: 'color-light', heads: 2, aspect: 'approach-medium' });
const crossing = createCrossing({ tracks: 1 });
scene.add(signal.group, crossing.group);

let s = 100;
renderer.setAnimationLoop((t) => {
  track.update(camera);                    // streams chunks and picks the tier by distance
  train.place(path, (s += 0.2), 1);        // front of the train at arc length s
  crossing.setActive(Math.abs(s - 300) < 120);
  crossing.update(1 / 60, t / 1000);
  renderer.render(scene, camera);
});
```

Track graphs: `buildTrack(railGraph(doc))` reads avioweave/terrain's map-package `rail/graph.json` (lon/lat, see its
`docs/FORMAT-rail.md`) or the sim's projected `railnet.json`. The full API is in [docs/API.md](docs/API.md).

## Develop

```sh
npm test                                   # 28 node tests: dimensions, determinism, geometry, trestle bents, aspects
python3 -m http.server 18771 --bind 127.0.0.1
NODE_PATH=<dir with playwright> node test/browser-demo.mjs http://127.0.0.1:18771/docs/ test/out --gpu
```

The browser test renders 24 demo views (every layout, usage, season, trestle, signal and the crossing) headless and
fails on console errors or blank frames; look at `test/out/*.png`. `test/screenshots.mjs` makes the README images.

## Roadmap

- Diamonds (crossings at grade between tracks), double slips and spring switches.
- Signals driven by a block model from the terrain signal layer; approach lighting; more aspect sets and
  position-light / color-position-light heads.
- Crossings with skewed roads, cantilever flashers, pedestrian gates and a crossing road panel; the sim's
  furniture-layer crossings switching to `createCrossing()`.
- Engine house with doors, turntable, coaling tower and water tank; larger stations with canopies.
- More rolling stock (autoracks, coil cars, refrigerator cars, bi-level coaches, steam), loads per car, heralds per road.
- Superelevation (cant) on curves and a track-class speed table.
- Texture LODs for rolling stock and a merged far tier for long trains.

### Lewis's wishlist (filed as issues, 2026-12-30)

Real-world railroad features and polish items from Lewis, each filed as its own issue:

- [#6](https://github.com/avioweave/railroad/issues/6) Engine house / roundhouse with turntable (inside + outside arc views)
- [#2](https://github.com/avioweave/railroad/issues/2) X-crossing / diamond: tracks crossing each other at grade
- [#10](https://github.com/avioweave/railroad/issues/10) Movable (swing or lift) bridge over water for boat passage
- [#15](https://github.com/avioweave/railroad/issues/15) Water tank for steam locomotive servicing
- [#17](https://github.com/avioweave/railroad/issues/17) Lineside mail bag pickup post
- [#7](https://github.com/avioweave/railroad/issues/7) Small-scale quarry/industrial coal train (Warren Heritage Society reference)
- [#18](https://github.com/avioweave/railroad/issues/18) Overgrown/grass-covered static-display track visual variant
- [#14](https://github.com/avioweave/railroad/issues/14) Portable clamp-on rail derail safety device (curved, orange)
- [#13](https://github.com/avioweave/railroad/issues/13) Steam locomotive with tender (coal car)
- [#19](https://github.com/avioweave/railroad/issues/19) Per-part close-up inspector camera mode for every asset type
- [#3](https://github.com/avioweave/railroad/issues/3) Tunnels through mountains
- [#12](https://github.com/avioweave/railroad/issues/12) Short overpass bridges: road-under-rail grade separation (pedestrian/1-lane/2-lane)
- [#5](https://github.com/avioweave/railroad/issues/5) Rail-under-road grade separation (skinny train passage under a road)
- [#16](https://github.com/avioweave/railroad/issues/16) Ballast texture/geometry realism (less pattern-y, softer edges)
- [#8](https://github.com/avioweave/railroad/issues/8) Grade-crossing road-to-rail level transition realism
- [#4](https://github.com/avioweave/railroad/issues/4) Pavement markings and advance warning signage before crossings
- [#9](https://github.com/avioweave/railroad/issues/9) Crossing gate arm motor sound
- [#11](https://github.com/avioweave/railroad/issues/11) Rail expansion-joint wheel-clack sound tied to heat

## License

Code: MIT (see [LICENSE](LICENSE)). three.js (MIT) is vendored for the demo in `docs/vendor`. The AvioWeave name and
icon and the social preview images (`docs/social-preview*.jpg`) follow the [AvioWeave logo terms](https://github.com/avioweave/brand-kit/blob/main/TRADEMARKS.md). Railroad names,
paint and reporting marks in the models are made up.

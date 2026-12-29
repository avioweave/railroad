# Accuracy notes and sources

The models aim at typical North American practice. Numbers come from published standards and public reference
data; where a value is a typical figure rather than a rule, it says so. No text, drawings or models were copied:
the sources gave dimensions, the geometry is our own code. Keys refer to `src/constants.js`.

## Track (`TRACK`, `RAIL_SECTIONS`, `TIE_TYPES`)

| value | used | source |
|---|---|---|
| Standard gauge 4 ft 8 1/2 in (1435 mm) between the rail heads | `TRACK.gauge` = 1.4351 m | 49 CFR 213.53 (gage limits by track class: min 4 ft 8 in, max 4 ft 9 1/2 in - 4 ft 10 in) [1] |
| Rail centerline offset | gauge / 2 + half a railhead | geometry from the gauge and the section |
| 136RE rail: height 7 5/16 in, head 2 15/16 in, base 6 in, web 11/16 in | `RAIL_SECTIONS['136RE']` | AREMA 136RE section as published by rail suppliers [2] |
| 115RE: height 6 5/8 in, head 2 23/32 in, base 5 1/2 in; 90 lb ASCE: 5 5/8 in high, 5 5/8 in base | `RAIL_SECTIONS` | supplier section tables [2]; the 90 ASCE figures are approximate |
| Wood crosstie 7 x 9 in x 8 ft 6 in, about 19.5 in on centers (about 3,250 ties per mile) | `TIE_TYPES.wood` | Railway Tie Association FAQ [3]; typical industry figures [4] |
| Concrete tie 8 ft 6 in long, about 11 in wide at the base, 9 in deep at the rail seat, 24 in on centers | `TIE_TYPES.concrete` | typical North American concrete tie [4]; exact section varies by maker |
| Minimum effective ties per 39 ft by FRA class (5 / 8 / 8 / 12) | `TRACK.minTiesPer39ft` | 49 CFR 213.109(b)(4) [5] |
| Jointed rail in 39 ft lengths | `TRACK.jointedRailLength` | standard rolled length (supplier tables list 39 ft and 80 ft) [2] |
| Ballast shoulder about 12 in beyond the tie ends, side slope 2 : 1 | `TRACK.ballastShoulder`, `ballastSlope` | typical AREMA-style ballast section; railroads publish their own standards |
| Track centers 14 ft | `TRACK.trackCenters` | common main-track spacing (13-15 ft is typical) |
| Open-deck bridge ties 8 x 10 in x 10 ft, close spacing | `TIE_TYPES.bridge` | typical; approximate |

Track height convention: a path's `y` is the formation level, 0.43 m below the top of rail (`TRACK.railTop`). Rail,
tie plate (3/4 in) and tie heights are real; the ballast under the ties is not modeled separately (only its visible
surface and shoulders), so the 0.43 m is a library convention, kept from AvioWeave Sim so its trains and crossings
line up.

## Turnouts (`TURNOUTS`)

Frog angle = 2 atan(1 / 2N) for frog number N (No. 10 = 5.725 deg). Switch point lengths (16 ft 6 in for No. 8 and
No. 10, 26 ft for No. 15, 39 ft for No. 20) and leads are the usual AREMA-style figures and are **approximate**. The
stand-alone `createTurnout` draws the diverging route as one curve from the points to the frog at the frog angle;
real turnouts use a switch angle, a closure curve and a straight frog, so its lead is a little longer. On graph
switches the geometry comes from the mapped tracks; the frog is placed where the inner rails actually cross, with
guard rails opposite it 1 7/8 in (flangeway) inside the running rail, and long switch ties under both tracks.

## Rolling stock (`ROLLING_STOCK`, `COUPLER`, `CLEARANCE`)

| value | used | source |
|---|---|---|
| Coupler (drawbar) center 31 1/2 - 34 1/2 in above the top of rail | `COUPLER.height` = 33.5 in | 49 CFR 231.31 [6] |
| AAR Plate C: 15 ft 6 in high, 10 ft 8 in wide | `CLEARANCE.plateC`; every car except the double stack and centerbeam fits it (a test checks) | AAR Plate C as listed in public references [7] |
| 4-axle road switcher: 59 ft 2 in over the coupler pulling faces, bolster (truck) centers 34 ft, 15 ft 6 in above the rails, 10 ft 3 1/2 in over the handrails, 40 in wheels, 9 ft truck wheelbase | `ROLLING_STOCK['road-switcher']` | EMD's published GP38-2 specifications [8] |
| Freight car wheels 36 in, truck wheelbase 5 ft 10 in (70 in) | all freight cars | standard 100-ton freight truck [9] |
| 50 ft boxcar 57 ft over couplers, truck centers ~40 ft 10 in | `boxcar` | typical; approximate |
| Coach 85 ft 4 in long, truck centers 59 ft 6 in, 12 ft 8 in high, 10 ft 6 in wide | `coach` | single-level intercity coach (Amfleet class) [10] |
| Hopper, covered hopper, tank, flat, gondola, caboose | their entries | typical cars of each type; approximate |
| `road-6` | 22.3 m body, 13.8 m truck centers | kept from AvioWeave Sim's 6-axle unit (approximate) |
| Double-stack well car: 20 ft 2 in to the top of the stack (8 ft 6 in box under a 9 ft 6 in high cube) | `intermodal` | AAR Plate H height, typical container heights; approximate |

Paint schemes and reporting marks are made up (WCVR / WCVX, "Warren County Valley Railway"). No real railroad logos.

## Grade crossings (`CROSSING`, `HORN`)

From the MUTCD 11th edition, Part 8 [11]: Crossbuck R15-1 48 x 9 in blades (Table 8B-1); flashing lights 8 or 12 in,
about 30 in apart, center 8-9 ft above the road crown, each lamp 35-65 flashes per minute, alternating (8D.02); gate
arm starts down at least 3 s after the flashers, is horizontal at least 5 s before the train, 3.5-4.5 ft above the
crown, vertical red and white stripes at 16 in, at least three red lights (tip steady, the others flashing with the
flashers), rises in 12 s or less (8D.03). Train horn: long, long, short, long, starting 15-20 s before a public
crossing (49 CFR 222.21) [12]; whistle posts about 1/4 mile out (common operating-rule practice).

## Signals (`SIGNAL_ASPECTS`)

Aspect names and head colors follow the common North American rulebooks (GCOR / NORAC style: Clear, Approach,
Advance Approach, Approach Medium, Medium Clear, Diverging Clear / Approach, Restricting, Stop). Railroads differ;
the table is a representative subset, not one railroad's rulebook. Lens size (8 3/8 in) and mast heights are
typical, approximate.

## Trestles (`TRESTLE`)

Timber pile trestle: pile bents (five piles, the outer two battered) with caps, stringers and ties, bents about 14
ft apart [13]; sway bracing per story on tall bents, longitudinal girts on tall trestles. Steel viaduct: towers of
two battered bents with alternating tower (30 ft) and girder (60 ft) spans, plate girder depth about span / 12;
typical, approximate.

## Sources

1. 49 CFR 213.53, Gage. https://www.ecfr.gov/current/title-49/subtitle-B/chapter-II/part-213/subpart-C/section-213.53
2. Rail section tables, e.g. Harmer Steel catalog 136RE (https://harmersteel.com/v2/wp-content/themes/kayjayone/catalog/25.pdf) and similar supplier pages.
3. Railway Tie Association, FAQ. https://rta.org/faqs
4. TxDOT Rail Highway Operations manual, track design. https://txdot.gov/manuals/rrd/rho/exhibit_a_and_pse_design/track_design-i1005639.html
5. 49 CFR 213.109, Crossties. https://www.ecfr.gov/current/title-49/subtitle-B/chapter-II/part-213/subpart-D/section-213.109
6. 49 CFR 231.31, Drawbars for freight cars; standard height. https://www.ecfr.gov/current/title-49/section-231.31
7. Loading gauge (North America). https://en.wikipedia.org/wiki/Loading_gauge ; AAR plate summary https://utahrails.net/freight-cars/AAR-plate-clearances.html
8. EMD, "Motive Power Dependability" brochure (ca. 1982), GP38-2 specifications. https://www.thedieselshop.us/Motive%20Power%20Dependability%20from%20EMD%20[ca%201982].pdf
9. Railroad car truck. https://en.wikipedia.org/wiki/Bogie
10. Amfleet. https://en.wikipedia.org/wiki/Amfleet
11. FHWA, MUTCD 11th edition, Part 8. https://mutcd.fhwa.dot.gov/pdfs/11th_Edition/part8.pdf
12. 49 CFR 222.21, Use of locomotive horn. https://www.ecfr.gov/current/title-49/subtitle-B/chapter-II/part-222/subpart-B/section-222.21
13. ASTM STP 46023, timber trestles (piles, caps, stringers, ties; outer piles battered). https://store.astm.org/stp46023s.html

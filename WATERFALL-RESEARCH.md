# Floating island waterfalls

**Fit the water to the rock first.** Then keep a few bright strands moving
deep into the clouds while slower spray peels away. The National Park Service
photo of [Bridalveil Fall in July](https://www.nps.gov/places/000/bridalveil-fall.htm)
is a useful reference for the windblown silhouette.

## Measurements before the rebuild

[The island generator](scripts/sky_islands.py) lowers the rim around 0.39 and
2.58 radians, then adds irregular ledges. The original 36-segment
cascade used the same nominal 7.93 m lip radius for both outlets.
We checked four stream centrelines per outlet at `u = 0.5`, excluding spray,
against the [exported crag](public/assets/sky-garden.glb) in island coordinates.

| Double-sided ray test | First outlet | Second outlet |
| --- | --- | --- |
| Down from y = 4 m at row 2, halfway to the lip | Water 0.21–0.37 m above the highest hit | Water 0.14–0.24 m above it |
| Down at row 8 | Three rays miss the rock | Water 0.09–0.17 m below the highest hit |
| Along each consecutive centreline segment, limited to its length | No crossings | All four streams enter rock at y = −0.35 to −0.24 m and exit at −1.56 to −0.93 m |

The row 2 fade-in already reaches 78%. A ledge overhead could explain the
row 8 reading alone. The segment hits confirm penetration, with face normals
giving negative dot products with the ray on entry and positive ones on exit.

The original shader scrolled spray and water at the same speed.
The colour came from a fixed blue-to-white gradient. Neither the moon
direction nor the angle to the viewer affected the highlights. In the side
view the effect looked like parallel, translucent strips.

## Changes in priority order

1. **Shape each outlet separately.** Seat the upstream water between wet
   banks. Match the outgoing tangent to the channel and clear the last ledge.
   Fold the sheet across its width and stagger the jets in depth so a side
   view still shows volume. Check edges as well as centrelines.
2. **Keep speed continuous.** The original foam crosses 1.69 m in 0.27 s,
   then its outward speed drops from 6.18 to 1.18–1.84 m/s. Store travel time
   in seconds on both sides of the lip. Carry the exit velocity into free fall
   with `y = yLip + vy * t − 4.905 * t²`. Scroll detail by travel time minus
   the shared clock so streaks stretch as they accelerate.
3. **Separate breakup from fading.** [Carrillo et al., figures 4–5](https://www.mdpi.com/2073-4441/13/11/1593)
   measured a shrinking clear core as air mixed in from both sides. Borrow
   that progression from their 2 m experiment. Let thinner strands break
   earlier. [DreamWorks’ InstaFalls, §1](https://history.siggraph.org/wp-content/uploads/2022/09/2019-Talks-Vanopstal_InstaFalls.pdf)
   feeds mist from slower, isolated droplets. Approximate this with narrow
   patches drifting downwind from the edges. The original fade halves at
   7.54 m of a 23.45 m drop. Let surviving streaks fade into the
   [near mist, 18 m below the camera](public/main.js). Keep a soft ending
   in low quality, which omits the cloud planes. There is no impact pool.
4. **Light the water and foam separately.** Use moving normals and a
   grazing sky reflection on clear folds. [Filament’s Fresnel model](https://google.github.io/filament/main/filament.html)
   gives water about 2% reflection head-on. For whitewater, adapt
   [Keen Games’ Enshrouded lighting and foam shader](https://static.graphicsprogrammingconference.com/public/2025/slides/water-simulation-and-rendering-in-enshrouded/Mantler-Koenen-water-simulation-rendering-in-enshrouded.pdf#page=40).
   Let foam raise opacity and soften moonlight across shadowed folds.

## Implementation

The [observatory and dial](public/garden.js) share a rigid cliff.
The [Blender builder](scripts/build-sky-garden.py) exports two beds with
quadratic guides. The [stream builder](public/waterfall.js) uses each
curve's endpoint and derivative for the launch position and velocity.
The shader pins the water at the lip and gives airborne spray a slower drift.
Reduced motion freezes both layers using the shared clock.

After rebuilding, all 3,600 longitudinal segments of the eight water ribbons
cleared the exported cliff. At the sampled upstream vertices, the water
surface was 3–9.2 cm above the bed. The [garden tests](test/garden.test.js)
repeat the check on both edges and the centre of each stream near the lip.

## Cost and review

The new mesh uses 7,808 triangles across two outlets, including spray,
up from 4,320. Both outlets share
[one transparent pass](https://threejs.org/docs/pages/Material.html#forceSinglePass)
per tower. At `?demo&auto&s=11&yaw=42`, the renderer submitted two towers
at both 3840 × 2160 and 5120 × 2880. Hiding the falls removed two draw calls
and 15,616 triangles from each frame. The test used Chromium with SwiftShader.
Hardware timing remains unverified, particularly the cost of overlapping
spray through [fragment overdraw](https://developer.nvidia.com/gpugems/gpugems3/part-iv-image-effects/chapter-23-high-speed-screen-particles).

Use the same camera for a front view and `?demo&auto&s=183&yaw=-82` for
the side. Compare the lip, edges and mist in motion and with reduced motion
enabled. Test `&quality=low` separately because that mode omits the mist planes.

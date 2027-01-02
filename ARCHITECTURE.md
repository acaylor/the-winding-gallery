# Architecture

How The Winding Gallery works, and why it is built the way it is.

## At a glance

```
 browser ──────────────────────────────────────────────────────────────┐
 │  public/main.js        the world: path, segments, plates, tour      │
 │  public/causeway.js    stone spans, level footings and ivy          │
 │  public/borders.js     fitted paving, curbs and planting beds       │
 │  public/scenery.js     streaming, distance fades and mesh detail    │
 │  public/sky.js         panorama, lunar projection and reflections   │
 │  public/finishes.js    shared material and lighting adjustments     │
 │  public/garden.js      landmarks, planting and falls                │
 │  public/islands.js     surface intersections and fitted roots       │
 │  public/footlights.js  local light on the path and flowers          │
 │  public/lanterns.js    floating paper lanterns and their flames     │
 │  public/wind.js        shared wind for the meadow and islands       │
 │  public/photos.js      shared previews, detail textures and retries │
 │  public/frames.js      adjustable frames, backs and title plaques   │
 │  public/gallery-math.js pure math (also imported by the test suite) │
 │  three.js (ESM import map → /vendor/three/…)                        │
 └──────────────▲───────────────────────────────────────────────────────┘
                │ HTTP
 ┌──────────────┴───────────────────────────────────────────────────────┐
 │  server.js (node:http, zero dependencies)                           │
 │    /api/photos            recursive scan of the photo directory     │
 │    /photos/<path>         image streaming (traversal-safe)          │
 │    /vendor/three[-addons] three.js straight from node_modules       │
 │    /*                     static files from public/                 │
 └──────────────▲───────────────────────────────────────────────────────┘
                │ started by
        bin/cli.js  (`winding-gallery ~/Pictures --port=4173`)
```

**No build step.** The browser imports ES modules directly; an import map
points the bare `three` specifier at the server's vendor route. What you
edit is what runs.

## Tech stack

| Layer | Choice | Why |
| --- | --- | --- |
| Runtime | Node ≥ 22 (26 LTS recommended, `.node-version`) | Node 26 is the recommended development runtime |
| Rendering | three.js r187 (only dependency) | WebGL scene graph; served from `node_modules`, resolved via `createRequire()` so npm hoisting can't break it |
| Post-processing | three.js `EffectComposer` + `UnrealBloomPass` | HDR bloom on a multisampled half-float target; sky-baked PMREM environment; moon shadows; `?quality=low` opts out |
| Server | `node:http`, hand-rolled routes | ~150 lines; no framework to version-manage |
| Package manager | pnpm 12 (`packageManager` field) | fast, strict, content-addressed store |
| Tests | `node --test` | zero test-framework dependencies |
| E2E harness | Chrome DevTools Protocol scripts | headless Chrome suspends rAF; CDP screenshot-pumping drives frames, `window.__winding()` exposes state |
| CI/CD | GitHub Actions | CI matrix (Node 22/24/26) · Pages deploy from `docs/` · tag-triggered npm publish |
| Publishing | npm **trusted publishing** (OIDC) | tokenless, provenance-attested; prereleases → `next`, stable → `latest`; release notes from `CHANGELOG.md` |
| Assets | Local files in `public/` | Models, maps, emblem, sky, type and starter exhibition follow the [asset policy](ASSETS.md#asset-policy). |

## The server (`server.js`)

A library with a CLI wrapper (`bin/cli.js` → `startFromArgv()`), which is
what makes it testable: `createGalleryServer(photoDir)` returns an
unstarted `http.Server` the suite binds to an ephemeral port.

- **`scanPhotos`** walks the photo directory (≤ 6 levels, ≤ 5 000 images,
  dotfiles and `node_modules` skipped), natural-sorted, URL-encoding each
  relative path.
- The CLI selects the bundled Monet exhibition when neither a directory
  argument nor a default `photos/` folder is present. `/api/photos?demo`
  serves that collection without scanning or changing the selected directory.
- **`safeJoin`** is the security boundary: decode, resolve against the
  root, require the result stays inside it. Handles encoded (`%2e%2e`)
  and malformed (`%zz`) escapes. Every file route goes through it.
- The photo route also checks the extension, folder depth and canonical
  path so skipped files and links within the collection stay out of view.
  The server opens the file before checking its ETag. A permission
  failure returns 403 even when the browser has a cached copy. An
  unchanged, readable file costs a revalidation request and no response body.
- Vendor routes serve three.js from wherever Node resolution finds it —
  `path.dirname(createRequire(import.meta.url).resolve('three'))` — which
  survives npm's dependency hoisting in installed packages.

## The client world (`public/main.js`)

**The path** is not stored geometry but a *process*: a heading integrated
over overlapping sine curvatures (`gallery-math.js`), sampled every
0.5 m. Curvature amplitudes are bounded (unit-tested) so the minimum turn
radius always exceeds the path width. This bounds local turning, but
does not guarantee that distant stretches never intersect. Height climbs ~2.4 m per 100 m with rolling
swells, so the horizon is never flat.

**Causeway.** Each 16 m segment has two vaults under the paving.
The stone and rock follow the curve of the path. Shared samples along
each boundary keep the edges aligned even after a segment is rebuilt.
Each plinth rests on a horizontal slab that steps inward to the vault.
A third batch carries the hanging ivy. Segments own their buffers and
share the material and texture maps.

**Path edges.** `borders.js` lays out the paving, planting beds and
lamp positions together. Each block follows the chord between its
ends, so the inner and outer courses fit the same bend. The 4.62 m
paved strip covers the full 4.4 m of lateral player movement. A single
mesh carries the soil and loose chips on both banks. Grass, bellflowers
and low rosettes follow the grade and stop short of the keeper's post.

**Segment streaming.** `scenery.js` visits segments nearest first,
keeping 180 m of path on either side of the walker. The extra distance
covers islands on the inside of a bend. The renderer culls the road
separately from those islands. Between 92 and 116 m from the eye,
opaque surfaces leave their coverage in the colour buffer's alpha
channel. The sky dome blends into the uncovered fraction in its usual
draw. Low quality requests an alpha channel on the canvas for this
step. Mesh detail transitions use complementary pixel masks in the
colour and occlusion passes. The masks stay fixed as time passes.

**Plates.** Each segment hangs `photos[segIdx % photos.length]` — an
endless gallery from a finite collection, deterministic per segment.
A plate requests a preview within 140 m along the path and releases
it past 148 m. `photos.js` queues up to three preview decodes at a time.
Repeated plates share a reference-counted texture of up to 1,536 px per
URL. On a map jump, incoming segments acquire their previews before
departing segments release theirs. This keeps shared images available
even if the two windows do not overlap. At default
quality, a plate within 7 m loads a second texture at up to 4,096 px on
the long edge. Inspection does this in both modes. The source image and
GPU limit both sizes. Leaving focus cancels the request or frees the
detail texture. Frames and camera framing follow the original aspect
ratio, including late decodes and viewport changes. Dropped connections
and server errors retry after 1 second, backing off to every 15 seconds,
until the photo loads or its plates are gone. Missing and undecodable
files get an unavailable card. The tour skips those frames even when
the request fails during the flight or stop. A new request can succeed
after the frame has left the cache.

**Frames.** `frames.js` keeps the photo plane as the picking target.
Each segment owns the geometry fitted to its photo and its inscription
texture. Plaque geometry, metal, wood and corner assets are shared.
The camera measures the caption before flying to the photo, including
after screen rotation. Both faces of a waygate use the same two-line
lettering layout as the plaques. All visible copies of a wing share a
texture that is released when the last gate leaves the scene.
Above 27 m (15 m on low quality), the renderer skips the fine trim by
shortening the index range and hiding the laurel instances. A 10% margin
prevents rapid switching. Shadow passes use the simple molding profile.

**Modes.** In `walk`, WASD and the arrow keys move along the path in
`(s, lateral)` coordinates with or without pointer lock. Pointer lock enables
mouse look. Scrolling or swiping glides along the path. Selecting a photo
moves the camera through `flying`, `inspect` and `returning` before the walk
resumes. The **Keeper's Tour** is a second state
machine layered on top (`travel → behold → dwell → depart`) that reuses
those same transitions, with a wisp (emissive core + additive glow +
point light) leading the way. Any input hands control back. A map jump
defers focus restoration until the first frame at the destination.

**Sky and lighting.** `scripts/build-sky.cpp` renders the clouds, galactic
dust and faint stars offline. `sky.js` maps this panorama onto a sphere,
projects the lunar map separately and bakes reflections with PMREM.
The sky draws after opaque objects so depth testing can skip hidden
pixels. Above 2560 × 1440 physical pixels, devices with an 8192-pixel
texture limit or higher use the 8K sky. A resize can upgrade the 4K sky
once without rebuilding the reflection probe.
An overhead cloud tile scrolls with the wind on the lower mist plane.
It uses the existing mist draw. Losing the WebGL context pauses the
walk. On restoration the renderer uploads its maps again and the
gallery regenerates the reflection probe.
`finishes.js` adjusts the shared materials before the height fog hook.
Radial distance keeps haze stable during camera turns. Air above the
path is clearer than the mist below. The moon's shadow camera moves in
whole shadow texels. The nearest local light gets a single shadow cube
that fades through changes of source. The three pendants beneath each
arch share the pool of lights with the posts, frames and gates.

At default quality the scene budget is 5120 × 2880 pixels.
Ambient occlusion and bloom work at up to
2560 × 1440. Only the scene target has depth and multisampling. The final
pass combines vignette, tone mapping and color conversion. Devices without
multisampling for RGBA16F use a single sample. If neither WebGL colour
buffer extension supports RGBA16F, the gallery selects low quality and
skips the reflection bake, which needs the same format. Low quality
keeps four of the six local lights and the original sky, and skips shadows
and post-processing. Its budget remains 2560 × 1440. Both modes poll a WebGL
fence to avoid queuing frames on slower GPUs.

**Footlights.** Each of the eight lamps per segment has a level stone
seat in the causeway mesh. The metal body blends into a lighter model
between 20 and 40 m from each bulb. Low quality uses that model
throughout. The same fluted opal shade stays lit at both detail levels
and fades with the road at the horizon.
When the walker enters a new segment, `footlights.js` indexes
nearby shades in a repeating 256 × 256 table with half-metre cells.
The table takes 1 MiB and uploads only on segment changes.
Stone, soil, leaves and metal read the nearest light position and calculate
falloff and highlights using the surface normal. The pools fade within
1.5 m of each bulb, so a single lookup covers each fragment. The spill
fades from 14 to 36 m from the eye, before the lamp leaves the table.
Foliage samples its painted colour inside the triangle and scales bright
highlights equally across all channels to preserve the tint.

**Sky lanterns.** `lanterns.js` shares a paper shader, a seed-generated
grain texture and two meshes across all segments. Each lantern has a
stable flight path and responds to the broad gust in `wind.js`. The
simple shell takes over at 36 m (18 m on low quality). Only nearby
lanterns write to the occlusion prepass. Reduced motion holds the drift,
tilt and wick at the same time as the rest of the scene.

**Landmarks.** `garden.js` places the Blender observatory and star dial
on alternating islands. Each segment owns its footlight and flower instance
buffers. The renderer tests each patch against the camera frustum using
a sphere that covers both detail levels and the full sway of the plants.
Each level draws only the patches that can contribute, updating its
instance buffer when that set changes. Both use the same original
transforms and colours. Between 10 and 19 m from each stem's root, the
colour and occlusion passes blend to simpler geometry. Low quality uses
the simpler mesh throughout. Plants keep their height and fade into the
same mist as the road.

**Wind.** `wind.js` samples a travelling gust at each plant's world-space
root, including the instance transform. A signed weight controls how
far each vertex can turn about that root. The same deformation runs in
the colour, moon and lamp shadow, and ambient occlusion passes. The only per-frame
update is a shared time uniform. Reduced motion sets it to zero, leaving
all vegetation in its authored pose.

**Floating islands.**
Each tower carries a basalt cliff, a grove and two waterfall outlets.
`waterfall.js` reads the channel curves from the cliff and uses their
exit velocities to build the falling streams. A single transparent draw
per tower covers both outlets, including the slower windblown spray.
All towers share the geometry, material, noise texture and clock.
Missing channel data disables only the waterfalls. A separate
Blender kit adds balloons, windmills and aqueducts beyond the path.
Reduced motion pauses the water, sails, star dial and floating landmarks.
On smaller islands, the near rock owns the rim plants. Tree and root
placement samples only the rock, so overhanging leaves cannot lift a tree.
`islands.js` indexes each detailed rock's triangles in a 32 × 32 grid
shared by all copies. Vertical rays test the triangles in one cell and
use the closest intersection from above or below.
Islands and pines blend between meshes over the last 16% of the near
mesh's range, including the ledge plants on the stone.

After startup, `window.__winding()` reports `sky` as `panorama` or `gradient`
and reports `garden` and `landmarks` as independent booleans. A missing
panorama uses the gradient. Either kit can be absent or incomplete
without interrupting the walk.

## Testing strategy

Four rings, cheapest first:

1. **Units** (`gallery-math`, changelog extraction, photo loading with a
   mocked network): invariants like "local turns stay wider than the
   causeway" and "the tour never re-targets the plate it stands at".
2. **HTTP integration**: real server on an ephemeral port — API shape,
   mime types, traversal rejection, vendor routes.
3. **Packed-tarball install** (`test/install.test.js`): `npm pack` the
   real artifact, install into a fresh prefix, boot the installed CLI,
   assert every endpoint. Exists because rc.1 shipped a bug only real
   installs could show.
4. **Browser checks**. With Playwright and Chromium installed for site
   captures, run `node scripts/check-gallery.mjs` to exercise graphics
   fallback, a late photo failure on tour and keyboard map navigation.
   The script starts its own loopback server with the bundled paintings.

## Release pipeline

The npm package includes the runtime assets and `ASSETS.md`. Editable
models and review renders stay under `assets/blender/` outside the package.
The [package size policy](ASSETS.md#package-size) calls for investigation
when size causes a download, installation or storage problem.

```
branch → PR (ci.yml: Node 22 + 24 + 26)
  └─ tag vX.Y.Z-rc.N  → publish.yml → npm dist-tag "next"   + GitHub prerelease
merge → main
  └─ tag vX.Y.Z       → publish.yml → npm dist-tag "latest" + GitHub release
```

`publish.yml` is the only workflow npm trusts (OIDC trusted publisher
pinned to this file). It installs with pnpm, tests, verifies the tag
matches `package.json`, extracts release notes from `CHANGELOG.md`
(`scripts/changelog-notes.js` — stable tags **fail the publish** if their
section is missing; prereleases use *Unreleased*), publishes with
provenance, then creates the GitHub release from those notes.
`pages.yml` assembles `docs/`, the six bundled Monet scans and fresh
4K screenshots for GitHub Pages. Capture uses the demo catalogue and
temporary wings containing those same scans for the map and gate views.
Capture waits for the photos requested by the streaming window, checks
detail on the inspected plate and waits for a render after decoding.

## Repository layout

```
bin/cli.js                  CLI entry (`winding-gallery`)
server.js                   HTTP server library + argv bootstrap
public/                     the app (index.html, main.js, style.css)
public/photos.js            shared previews and focused photo textures
public/frames.js            frame geometry, mounts and plaque lettering
public/causeway.js          vaults, plinth foundations and lamp seats
public/borders.js           paving, curbs and planting beds
public/sky.js               panorama, lunar projection and reflections
public/finishes.js          material and lighting adjustments
public/footlights.js        local lighting of paving and plants
public/lanterns.js          paper lantern geometry, shading and flight
public/garden.js            garden kit, landmarks, planting and water
public/islands.js           cliff surface queries and root fitting
public/wind.js              plant motion and matching shadow and normal passes
public/meridian.svg         favicon and gallery emblem
public/gallery-math.js      pure logic shared with tests
public/assets/              runtime models, maps, type and paintings (ASSETS.md)
assets/blender/             editable scenes and review renders
scripts/make-sample-photos  dependency-free PNG conjurer
scripts/changelog-notes.js  Keep-a-Changelog → release-notes extractor
test/                       node --test suite (units, HTTP, tarball, changelog)
docs/                       GitHub Pages source
.github/workflows/          ci.yml · publish.yml · pages.yml
CHANGELOG.md                Keep a Changelog (drives release notes)
MILESTONES.md               development chronicle
```

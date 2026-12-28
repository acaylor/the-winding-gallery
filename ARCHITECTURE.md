# Architecture

How The Winding Gallery works, and why it is built the way it is.

## At a glance

```
 browser ──────────────────────────────────────────────────────────────┐
 │  public/main.js        the world: path, segments, plates, tour      │
 │  public/sky.js         panorama, lunar projection and reflections  │
 │  public/garden.js      landmarks, planting, paper lights and falls │
 │  public/photos.js      shared previews, detail textures and retries │
 │  public/gallery-math.js pure math (also imported by the test suite) │
 │  three.js (ESM import map → /vendor/three/…)                        │
 └──────────────▲───────────────────────────────────────────────────────┘
                │ HTTP
 ┌──────────────┴───────────────────────────────────────────────────────┐
 │  server.js (node:http, zero dependencies)                            │
 │    /api/photos            recursive scan of the photo directory      │
 │    /photos/<path>         image streaming (traversal-safe)           │
 │    /vendor/three[-addons] three.js straight from node_modules        │
 │    /*                     static files from public/                  │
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

**Segment streaming.** The world exists only near the walker: every 16 m
segment (a mortar ribbon under two instanced flagstone batches, three curb
stone batches, one plate, one lantern, occasional arches,
runes, drifting rock islets) is built ~170 m ahead and disposed ~40 m
behind. Everything a segment allocates is tracked in a `disposables`
list; shared geometries/materials/textures are never disposed.

**Plates.** Each segment hangs `photos[segIdx % photos.length]` — an
endless gallery from a finite collection, deterministic per segment.
`photos.js` queues up to three preview decodes at a time. Repeated plates
share a reference-counted texture of up to 1,536 px per URL. At default
quality, a plate within 7 m loads a second texture at up to 4,096 px on
the long edge. Inspection does this in both modes. The source image and
GPU limit both sizes. Leaving focus cancels the request or frees the
detail texture. Frames and camera framing follow the original aspect
ratio, including late decodes and viewport changes. Dropped connections
and server errors retry after 1 second, backing off to every 15 seconds,
until the photo loads or its plates are gone. Missing and undecodable
files are not retried.

**Modes.** In `walk`, WASD and the arrow keys move along the path in
`(s, lateral)` coordinates with or without pointer lock. Pointer lock enables
mouse look. Scrolling or swiping glides along the path. Selecting a photo
moves the camera through `flying`, `inspect` and `returning` before the walk
resumes. The **Keeper's Tour** is a second state
machine layered on top (`travel → behold → dwell → depart`) that reuses
those same transitions, with a wisp (emissive core + additive glow +
point light) leading the way. Any input hands control back.

**Sky and lighting.** `sky.js` projects the cloud panorama and lunar map
and bakes reflections with PMREM. The moon and nearest lamp cast shadows.
Low quality keeps four of the six local lights and skips shadows and
post-processing. The pixel budget is 3840 × 2160 at default quality and
2560 × 1440 at low quality. Both modes poll a WebGL fence to avoid
queuing frames on slower GPUs.

**Landmarks.** `garden.js` places the Blender observatory and star dial
on alternating islands. Each segment owns its footlight and flower instance
buffers. The flowers draw only within 32 m of the segment centre. Waterfalls
share one geometry, material and time uniform across the walk. A separate
Blender kit adds balloons, windmills and aqueducts beyond the path.
The moving sails and floating landmarks pause with reduced motion.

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
4. **CDP end-to-end** (scratchpad scripts, run against a live build):
   glide, behold/return, tour progression and cancellation, screenshots.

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

## Repository layout

```
bin/cli.js                  CLI entry (`winding-gallery`)
server.js                   HTTP server library + argv bootstrap
public/                     the app (index.html, main.js, style.css)
public/photos.js            shared previews and focused photo textures
public/sky.js               panorama, lunar projection and reflections
public/garden.js            garden kit, landmarks, planting and water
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

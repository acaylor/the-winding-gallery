# Changelog

All notable changes to The Winding Gallery are recorded here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and the project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
The publish workflow reads this file to populate GitHub release notes:
stable tags require a matching version section; prerelease tags publish
whatever stands in **Unreleased**.

## [Unreleased]

## [0.10.0] - 2027-01-01

### Added

- Wind moves grass, bellflowers, trees and hanging ivy together. Floating
  paper lanterns drift and tilt in the same breeze. The system's reduced
  motion setting keeps them still.
- Empty photo folders now offer a link to the built-in Monet exhibition.
- If WebGL 2 is unavailable, the gallery explains how to retry. A graphics
  reset pauses the walk until the device recovers or you reload the gallery.

### Changed

- Raised the default scene budget from 3840 × 2160 to 5120 × 2880.
  The new twilight sky uses a 4K or 8K panorama of clouds and stars,
  selected for the display and GPU. A moving cloud layer sits below the
  waterfalls. Photos still load up to 4,096 pixels on the long edge.
- Rebuilt the floating islands with fractured ledges, moss and firs.
  Water follows carved channels over the rim before breaking into
  moonlit streams, foam and windblown spray.
- Reworked the observatory, windmill and aqueduct with dressed stone,
  recessed windows and weathered copper. A telescope projects through
  the dome, the star dial turns around its jewel and the balloon carries
  a woven basket with four lamps.
- Stone vaults support the causeway. Stepped foundations, fitted curbs
  and level lamp seats follow the slopes and bends. Moon phases adorn
  the path arches and recessed lanterns light the wing gates.
- Footlights cast light on the flower beds and paving. Hanging lamps
  light the arches, and softer reflections preserve detail in the
  stonework and metal.
- Pictures sit in walnut-backed gilt frames with brass and enamel
  plaques. Longer titles wrap onto a second line.
- Map jumps reuse previews of repeated photographs. Placing trees and
  roots on distant islands now requires fewer checks against the rock.
- The updated Blender scenes use relative paths for textures and render
  output so you can move the project between machines.

### Fixed

- Turning back keeps the path and landmarks in view. Distant scenery
  fades into the sky, and islands and pines blend between detail levels.
- Grass and flowers keep their height as you approach. Curb lights change
  detail individually and keep their amber glow. Fixed white flashes on
  plants and lamp posts during these transitions on NVIDIA OpenGL.
- Long wing names wrap on both sides of each gate and in the map. The
  gallery releases lettering textures when their last gate leaves view.
- On small screens, close-ups leave room for the caption and plaque.
  Map navigation no longer moves the walker or starts a tour, and closing
  the map restores keyboard focus even after a jump.
- Missing, unreadable or corrupt photos show a **Photo unavailable** card.
  Guided tours skip them even when loading fails during a stop.
- WebGL 2 devices without floating-point render targets automatically use
  reduced effects. Incomplete garden models no longer block startup.
- The local server revalidates cached photos, scripts and models. Direct
  photo requests respect the scanner's folder depth, hidden file and
  symbolic link exclusions.
- Website screenshots wait for the requested photos to render, including
  full detail on the inspected painting. Distant empty frames no longer
  block capture.

## [0.9.0] - 2026-12-28

### Added

- Striped hot air balloons, windmills with turning sails and tree-lined
  aqueducts along the path, with editable Blender models.
- A full-size Monet exhibition on the project site and in the README.

### Changed

- Raised the default rendering budget to 4K. Nearby and inspected
  photographs now load up to 4,096 pixels on the long edge. Low quality
  loads this detail only for an inspected photograph.
- Walking previews are now up to 1,536 pixels on the long edge, down from
  2,048, in both quality modes.
- Softened reflections on the frames and stonework and reduced lantern bloom.
- Replaced the cool fill light with a warm one, cleared the fog around
  nearby islands and increased the stars from 1,600 to 4,200. Dimmed the
  Moon, lightened the vignette and brightened the observatory and its crag.
- Fireflies are hidden while a photograph is inspected.
- Replaced all six Monet reproductions with 3,000-pixel-wide museum scans.
  The site captures the gallery in 4K using these paintings.

### Fixed

- Photographs that fail to load because of a dropped connection or server
  error now retry instead of staying blank until the page is reloaded.
- Frame moldings now face the viewer. Their triangles were wound backwards,
  which hid the front of the molding.

### Removed

- Three obsolete gallery screenshots from the Blender source directory.

## [0.8.0] - 2026-12-18

### Added

- A Blender observatory, star dial, illuminated arch inlays, footlights and
  bellflowers, with waterfalls and drifting paper lanterns.
- Six Claude Monet paintings for fresh installs without a `photos/` folder.
  Use `?demo` to visit this exhibition from any collection.
- Touch navigation, fullscreen and a guided tour button at the entrance.
- Reduced-motion support skips the entrance and close-up transitions,
  removes walking bob and freezes ambient animation.

### Changed

- Reframed the entrance and walk around rolling bends, a cloud panorama,
  a mapped Moon and warm lantern light in both quality modes.
- Turned the frames toward approaching visitors and moved captions below
  the art. Close-ups refit when the screen rotates.
- WASD works without pointer lock. Escape cancels a flight to a photo.
  Walking hints stay visible until toggled with **H**. Map travel now
  lands 7 m before a wing's first segment, up from 4 m.
- Switched from AgX to linear tone mapping, from 4× to 2× MSAA and from
  PCFSoft to PCF shadows. Increased fireflies from 140 to 300 and capped
  the entrance at 30 frames per second.
- Updated three.js from 0.185 to 0.187.

### Fixed

- The walk remains available if a Blender garden part is missing or renamed.
- A tap that stops a tour no longer opens a photo. Enter and Space stop
  the tour without activating the focused Tour button again.
- Plaques, hover labels and captions preserve punctuation in artwork titles.

### Removed

- Retired the procedural sky shader, distant horizon islands and their
  lantern-town sparks. A gradient remains available if the panorama fails.
- Removed shadows from the walker's light. The Moon and nearest lamp still
  cast shadows at default quality.

## [0.7.0] - 2026-10-06

### Changed

- Rebuilt the island silhouettes and pine crowns, added a shared limestone
  color/roughness surface, and connected the arch and waygate foundations to
  the causeway. Continuous instanced flagstone courses replace loose shoulder
  slabs; stone alignment stays upright on sloping bends.
- Retuned moonlight, contact occlusion, bloom, and vignette; removed film grain
  that obscured dark surfaces. Lantern flicker now preserves halo opacity.
- Nearby islands cast shadows; frame corner inlays use one instance batch per
  photo instead of four draw calls. Asset fallbacks and low quality remain.

### Added

- Small Blender brass corner inlays that follow photo sizing, with shaded frame
  grooves and softer reflections. Lantern and plinth materials gain exported
  patina colors, rougher metal, and consistently scaled stone textures.

- Three Blender floating islands with layered cliffs, tapered undersides, tiled
  rock textures, fitted hanging roots, and simpler distance meshes. Includes
  editable sources and a studio preview; scanned rocks remain as fallbacks.

- Three Blender mountain pine silhouettes with geometric needle sprays, simpler
  distant versions, and roots fitted to island surfaces. Trees share compressed
  geometry and materials, retain synchronized island motion, and fall back to
  procedural trees if the kit cannot load.
- A Blender paving kit with three rounded, irregular curb variants and two shallow
  flagstones placed along the path shoulders. The kit shares one material and
  uses instancing, with editable sources, a studio preview, and rebuild script.
- Blender-authored stone arches and waygates with individual courses, beveled
  edges, a raised arch keystone, and brass detailing matching the gallery props.
  Includes editable sources, a studio preview, and a reproducible build script.
- An asset upgrade checklist covering architecture, paving, pines, islands,
  and frames. Waygates retain dynamic wing labels and existing lights; both
  new models share resources and retain procedural load-failure fallbacks.

## [0.6.0] - 2026-09-06

### Added

- Original Blender-authored bronze keeper lanterns and carved stone gallery
  pedestals now ship as shared GLB assets, with editable source scenes,
  a studio preview, and a reproducible Blender build script.
- The new props use the existing CC0 rock textures for stone detail and are
  documented alongside their MIT-licensed project provenance.

### Fixed

- Gallery movement and map scrolling now stop while overlays, inspection or
  the automated tour have control; any key cancels an active tour, and empty
  galleries can enter and explore the path.
- Portrait viewports now receive the correct inspection framing, and
  decoded bitmap resources are closed when textures are released or loading
  is cancelled.
- The server rejects NUL-containing URLs, ignores symlinks and other
  non-regular files during photo scans, caps scans at 5,000 photos, and
  reports the actual port when started with `--port=0`.
- Changelog release-note extraction matches exact version headings.

### Changed

- Gallery segments clone shared prop geometry and materials so the new assets
  remain inexpensive to stream and dispose safely.
- Lantern placement now uses the exported prop's explicit light center.
- Failed prop loads retain the procedural lantern and plinth fallbacks, while
  loaded props receive the gallery's shadow and height-fog treatment.
- The README and asset catalog now distinguish original MIT-licensed work from
  third-party CC0 assets, and local Blender backup files are ignored.

- Photo loading rejects failed HTTP responses and cleans up stream and
  image resources reliably; the packed-install regression test discovers the
  ephemeral port from the CLI instead of choosing a random one.
- Temporary test fixtures are cleaned up through test hooks.
- Architecture and README wording now describes the path's local-turning
  guarantee and the quality-dependent shadow behavior accurately.

## [0.5.0] - 2026-07-18

### Added

- **The breathing sky** — the backdrop stops being a gradient:
  - The mist sea below the causeway is now a slow, breathing cloud sea —
    domain-warped noise billows on two drifts, moonlit on their crests,
    with a fainter parallax layer beneath.
  - A milky-way band crosses the night, warm at its core and cool at its
    edges, over faint nebulae; stars now vary in size and brightness,
    a few carry their own colour, and some of them twinkle.
  - Far islands melt into the haze instead of standing as black cutouts.
- **Stone in shadow** — unlit surfaces show material, not silhouette:
  - The ambient floor rises to a cool moon-blue, so arches, curbs and
    posts keep their texture in the dark while lantern pools still rule.
  - Walker and lantern shadow maps doubled to 1024; a stronger moon-side
    rim gives every structure a legible edge against the sky.
  - Distant curbs no longer strand as floating black slabs where the
    deck fell into fog — the far path reads as one connected ribbon.
- **The filmic grade** — AgX tone mapping across every quality level,
  with re-tuned exposure and bloom; a whisper of vignette and animated
  film grain on the default pipeline. (Behold-mode depth of field was
  evaluated and deliberately left out — the pass could not share the
  occlusion+bloom pipeline within the frame budget.)
- **Needle foliage** — the mountain pines' canopies are now layered
  needle-fan cards painted at runtime onto a canvas texture (deep green
  to dusty sage, warm tips), cupped over a dimmed silhouette core; the
  island grass tufts grew individual tapered blades. Still no asset
  shipped, and no two trees alike.

## [0.4.0] - 2026-07-14

### Added

- **The grounded night** — light that behaves like light:
  - A GTAO ambient-occlusion pass: corners, seams and contact points
    darken the way night stone should (the pass keeps sprites, glows and
    the photographs themselves out of its depth buffer, so no plate ever
    gathers AO dirt).
  - The walker's travelling lantern-light and the two nearest flames now
    cast true point-light shadows; contact dark is baked into the feet
    of every standing stone.
  - Ambient rebalanced away from the flat hemisphere wash — form now
    comes from the moon and the flames (`PCFSoft` filtering).
- **Stonework** — the built world gains mass and craft:
  - The causeway is a stone hull with ragged flanks and a keel, so
    distant bends read as a floating bridge instead of a paper ribbon;
    the deck crowns gently to shed moonlight.
  - Anti-tiling paving: a second offset sample of the stone blended in
    by low-frequency noise, with slow tone drifts and moss creeping in
    from the edges — the texture grid never resolves.
  - Curbs settle instead of hovering: sunk into the deck, leaning at
    individual angles, each stone its own proportions and tint.
  - Museum-grade frames: a stepped-ogee molding swept around each plate,
    mitred at the corners, rabbet lip over the photo's edge, gilded in
    full metal under a streaked roughness so lantern-light slides.
  - Plinths gain carved footings and necks; pillars, lintels and arches
    keep their stone grain at world scale.
- **The living world** — the islands stop being props:
  - Windswept mountain pines in the Huangshan manner, grown procedurally
    from each segment's seed — a leaning wind-trained trunk and flat
    cloud-pruned needle tiers; no two alike, and no asset shipped.
  - Islands grow moss on their upward faces, carry grass tufts and
    fallen stones settled by raycast onto the actual rock, and trail
    roots into the sky beneath.
  - Height fog: the night thickens below the walker, so distant path and
    low islands sink into the mist sea; stray wisps of it lap at the
    causeway's flanks.
- **The luminous night** — a visual-fidelity pass over the whole realm:
  - Real bloom (post-processing): lantern flames, the moon, the keeper's
    wisp and the fireflies now genuinely glow.
  - The night sky baked into an environment map, so the gold frames and
    lantern metal finally have something to reflect.
  - Moon shadows that travel with the walker; plinths, gates, curbs and
    lanterns ground themselves on the path.
  - A pool of real point lights that visits the nearest lantern flames
    and photo plates — the path is lit by its own lanterns.
  - A slow sea of moonlit mist beneath the causeway, an aurora breathing
    over one shoulder of the sky, a faint river of stars, and far-off
    island silhouettes carrying lantern-town sparks.
  - Ambient-occlusion and roughness maps on the paving and rock
    (ambientCG, CC0), and a cool rim-fill so off-path silhouettes keep
    their shape.
  - `?quality=low` keeps the previous lightweight pipeline (no bloom,
    shadows, occlusion, height fog or mist) for modest machines — the
    pines and island dressing appear at every quality.
- **Real floating islands** — the drifting rocks are now photoscanned
  boulders (Poly Haven, CC0; simplified and meshopt-compressed to
  60–112 KB each) instead of procedurally jittered shards. The far
  horizon silhouettes share their outlines.

### Fixed

- Decorative arches stood at each segment's midpoint — exactly where
  every photo plate stands — so plates overlapped the arch each time
  one appeared. Arches now stand at the segment's start, clear of the
  plates.
- Sky-gradient banding, dithered away in the sky shader.

## [0.3.0] - 2026-07-06

### Added

- **Wings & Waygates** — subfolders become *wings* of the gallery. Each
  wing's photographs hang together on the path, and a stone waygate
  carved with the wing's name (gold on both faces, flame-lit pillars)
  marks where it begins. The HUD shows the wing you are walking; the
  plate panel names the wing a photograph belongs to.
- **The Wayfarer's Map** — press `M`: every wing listed with its plate
  count and a *you are here* mark. Choosing one fades the night and sets
  you down just before that wing's waygate, facing down the path.
- `/api/photos` now returns `wing` per photo and a `wings` summary;
  photos are grouped so each subfolder is contiguous on the path.
- Wing helpers (`groupWings`, `wingOfPlate`, `waygateWing`,
  `segForPlateAhead`) in `gallery-math.js`, unit-tested.
- `MILESTONES.md` — a chronicle of the project's development and the
  lessons each stage taught.
- `ARCHITECTURE.md` — the tech stack and how the pieces fit together.
- This changelog, wired into the publish workflow: release notes on
  GitHub are now populated from the matching section here.

## [0.2.0] - 2026-07-06

### Added

- **The Keeper's Tour** — press `T` (or visit `?tour`) and a glowing wisp
  leads a self-playing exhibition: it drifts ahead to the next plate, the
  view flies in and beholds the photograph for a few seconds with its
  plaque panel shown, then glides on, forever. Any movement key, click,
  scroll or `Esc` hands the path back to the walker. Pair `?auto&tour`
  for a kiosk or TV slideshow.
- A tour badge in the HUD while the keeper leads, and `T` added to the
  control hints.
- Plate-targeting helpers `plateS` / `nextPlateIndex` in
  `gallery-math.js`, unit-tested — including the invariant that the tour
  never re-targets the plate it is standing at.
- A packed-tarball regression test: `npm pack` the real package, install
  it into a fresh prefix, boot the installed CLI and assert every
  endpoint serves (`test/install.test.js`).

### Fixed

- **three.js served 404 in real npm installs.** npm hoists `three` to a
  sibling `node_modules`, so the server's hardcoded
  `ROOT/node_modules/three` path only worked inside the dev repo — every
  npm-installed gallery was a black screen. Caught by the `0.2.0-rc.1`
  prerelease; the server now locates three via Node module resolution
  (`createRequire().resolve()`).

### Changed

- The publish workflow routes prerelease versions (`x.y.z-*`) to the
  npm **`next`** dist-tag; stable versions go to `latest`.

## [0.1.0] - 2026-07-06

### Added

- The gallery itself: point the server at any directory of photographs
  and walk an endless, gently climbing cobblestone causeway adrift in a
  night sky — every image a gold-framed plate on its own plinth with a
  brass plaque, numbered in Roman numerals, lit by lanterns and
  fireflies.
- First-person controls (pointer lock + WASD, `Shift` to hurry), scroll
  gliding, and **behold** mode (`E`/click): the view flies up close and a
  parchment panel names the plate.
- A zero-dependency Node server with recursive photo scanning,
  path-traversal-safe streaming, and three.js served straight from
  `node_modules` — no build step.
- Procedurally generated world: winding path integrated from overlapping
  sine curvatures (provably never knots), segment streaming with full
  geometry/texture disposal, reference-counted photo textures downscaled
  off-thread to 2048 px.
- Real CC0 assets: ambientCG cobblestone/rock/bark PBR textures and the
  Khronos lantern model, slimmed from 9.6 MB to 271 KB (`ASSETS.md`).
- Sample-plate conjurer: eight procedural landscapes written by a
  dependency-free PNG encoder (`npm run samples`).
- `winding-gallery` CLI, test suite on `node --test`, CI across Node
  versions, npm publishing via OIDC trusted publishing, and the official
  site on GitHub Pages.

[Unreleased]: https://github.com/acaylor/the-winding-gallery/compare/v0.10.0...HEAD
[0.10.0]: https://github.com/acaylor/the-winding-gallery/compare/v0.9.0...v0.10.0
[0.9.0]: https://github.com/acaylor/the-winding-gallery/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/acaylor/the-winding-gallery/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/acaylor/the-winding-gallery/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/acaylor/the-winding-gallery/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/acaylor/the-winding-gallery/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/acaylor/the-winding-gallery/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/acaylor/the-winding-gallery/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/acaylor/the-winding-gallery/compare/a125076...v0.2.0
[0.1.0]: https://github.com/acaylor/the-winding-gallery/commits/a125076

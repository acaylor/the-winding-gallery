# Visual fidelity pass

Based on PR 24 (`0d333ad`), developed on `codex/visual-fidelity-pass`.
The review stretch is the causeway around 128–160 m, viewed with `?auto&s=140`.
The same reusable surfaces, geometry, and lighting apply throughout the gallery.

## Visible changes

- Continuous fitted limestone flagstones, staggered cross-joints, centre wear,
  and recessed mortar replace the disconnected slabs over fine cobblestones.
- Corbelled foundations connect the arch and waygate piers to the causeway.
- Three distinct fractured island footprints/profiles replace concentric rings.
  Broad planes, edge bevels, and weighted normals give them readable surfaces.
- Pines gain irregular branch tiers, secondary twigs, directional needles,
  and small dark inner crowns that keep foliage visible at walking distances.
- Locally generated limestone color and roughness maps separate porous stone
  and worn grains. The twilight gallery adjusts several materials at runtime.
- Film grain is removed; sky dithering, vignette, bloom, contact occlusion,
  moonlight, and fill are retuned. Lantern flicker preserves the intended halo
  opacity rather than replacing it every frame.
- Near islands cast shadows. Frame ornaments use one four-instance batch per
  photo, with rotations instead of unsupported negative instance scales.

## Twilight gallery materials

The studio previews show the source meshes. In the browser, `public/main.js`
and `public/finishes.js` adjust the materials before instancing. Check the
finished lighting on the path.

| Model | Browser adjustment |
| --- | --- |
| `gallery-islands.glb` | Both detail levels use the external Mossy Rock color and normal maps. The embedded limestone color and rock normal still download with the GLB but go unused. The embedded roughness map remains active. |
| `keeper-lantern.glb` | The nonmetallic Honey opal diffuser grades from amber edges to a hot core. The light falloff on the cage accounts for the width of the source. |
| `gallery-paving.glb` | Curbs and flags use tint `#b6bad1`, roughness map at full strength and normal scale 0.34. |

The metal shader uses the [foundry map](ASSETS.md#procedural-detail-maps)
to vary surface relief, color, roughness and metalness. The bronze
has a rougher base finish than the brass. The frame uses a narrow raised fillet, a
dark cove and gilded beads around the photograph.

`public/garden.js` lights the windows and shades. `public/finishes.js` applies
limestone to the buildings, patina to the copper roofs and the Mossy Rock
maps to the basalt cliffs. The arch and waygate reuse the lichen scan
along ledges and near the ground. A shared foliage shader softens highlights and lets moonlight
through the firs, ivy and bellflowers. The
[sky garden preview](assets/blender/sky-garden-preview.png) shows the
individual parts under studio lighting. The measurements below describe
the earlier fidelity pass.

## Verification

- All 32 existing tests passed (`node --test`).
- The package-install test passed again after adding both limestone texture
  routes to its packaged-asset assertions.
- `node --check public/main.js` and `git diff --check` passed.
- Rebuilt the changed GLBs, editable Blender sources, and studio previews using
  Blender 5.2.2. Inspected the resulting studios and browser captures.
- Chromium at 1280 × 800: default and low-quality views loaded all photographs,
  1,344 flagstones, 56 frame corners, and fitted roots with finite coordinates.
  No JavaScript or WebGL console errors in either quality mode.
- The smallest paving up-axis component was 0.9963: the slabs remain upright
  on the sampled sloping/bending path. A full path basis fixes the roll observed
  in the first integration capture.
- Low-quality photo inspection and return to walking completed successfully.
- Deliberately blocked all seven `gallery-*.glb` requests: procedural/scanned
  fallbacks remained usable, photographs loaded, and geometry stayed finite.
  The seven expected failed-request console messages were the only errors.

## Measured asset sizes and triangle counts

These measurements describe the earlier fidelity pass. Sizes include
embedded textures. Triangle counts cover one asset or variant before
instancing, shadows and postprocessing.

| Asset | Size | Triangles |
| --- | ---: | ---: |
| Arch | 918 KiB | 4,644 |
| Waygate | 960 KiB | 5,940 |
| Paving kit | 780 KiB | Curbs 92–96; flags 92–100 |
| Island kit | 794 KiB | Near 402–476; far 112–132 |
| Pine kit | 1,831 KiB | Near 15,258–15,880; far 3,106–3,214, including roots |
| Frame corner | 29 KiB, unchanged | 644; four per photo |
| Standalone limestone maps | 615 KiB | Two 512 × 512 images |

Paving uses five instance batches per segment: three curbs and two flags.
Corners use one draw per photo instead of four. Shared prototype geometry and
materials survive segment disposal; only per-segment buffers and fitted roots
are disposed. Low quality disables shadows and uses shorter LOD distances.

## Captured rendering cost and limits

At the same default-quality camera (`s=140`), with the full frame's shadow and
composer passes counted:

| Capture | Draw calls | Submitted triangles |
| --- | ---: | ---: |
| PR 24 | 1,464 | 3,263,381 |
| Fidelity pass | 1,368 | 3,268,981 |

The final low-quality view at `s=40&yaw=35` recorded 489 calls and 549,114
triangles. These are single-view diagnostics, not a hardware FPS benchmark.
The software renderer used for capture cannot establish target-device speed.
Light flicker, bobbing, visibility, and scenery distribution vary; changed curb
placement also changes the seeded scenery downstream. Do not interpret this as
a controlled benchmark of one isolated rendering change.

The larger embedded surface textures increase download size. Far pines preserve
canopy coverage, but nearby foliage still has a substantial triangle cost. The
three island designs remain a limited kit; this pass establishes a more coherent
scene and does not claim photorealism or exhaustive performance validation.

## Review artifacts

The [archived comparison captures](https://github.com/acaylor/the-winding-gallery/tree/999e1137f7f3b4d6738a98c781eee34b06d122ac/assets/blender)
include the frame study and the two walking views at 140 m, captured at
1280 × 800. The repository keeps studio previews alongside the editable
Blender models, including the [balloon, windmill and aqueduct](assets/blender/sky-landmarks-preview.webp).

The Pages workflow captures current gallery views at 3840 × 2160 with
the Monet exhibition. See [asset provenance and rebuild instructions](ASSETS.md).

## Checks for the changes since 0.9.0

For an entrance comparison, use `/?demo&auto&s=11&yaw=42` at 3840 × 2160
with reduced motion enabled. Wait for the nearby plates to load. Read
`renderer.info.render` after the composer draws, with automatic resets
disabled and one reset immediately before rendering.

| Entrance view | Draw calls | Triangles across all passes |
| --- | ---: | ---: |
| 0.9.0 | 1,085 | 1,932,864 |
| Before the planting fix | 1,144 | 4,440,421 |
| Full-height planting | 1,204 | 4,880,329 |
| Individual curb light transitions | 1,206 | 4,932,745 |

The denser scenery increases geometry work. Chromium with SwiftShader
also rendered the entrance, star dial and waterfall at 5120 × 2880.
Frame rates still need checking on the target GPU.

Additional checks exercise scenery changes outside the entrance.

- Walk from 2 m through the first arch and look back. The flowers
  beyond the arch should be visible from the start and hold their
  height on approach. Repeat with reduced effects. In both modes check
  the beds at the edges of the screen while turning. Watch the amber
  glass beyond the arch and the colour of the flowers beneath it as
  the individual lamp housings gain detail. Include NVIDIA OpenGL in
  this check. At 4.6 m, look below Water Lilies for a white band across
  the beds and along the lamp posts. Early pixel discards caused this
  on OpenGL even when the same GPU rendered the scene correctly on Vulkan.
- Compare vertical placement rays with full mesh intersections on all
  three small islands. `test/islands.test.js` checks both sides of the
  rock over 720 rays with varied scale, heading and position.
- For a streaming stress test, populate 5,000 one-picture wings by
  cycling the six demo URLs. At default quality and 1920 × 1080, jump
  from 12 m to 396 m, advance in 3,040 m steps to 79,436 m, then return
  to 396 m and 12 m twice. The scene held at most 24 sections and 24
  gate labels. Across 32 sampled views, WebGL reported no errors.
  This exercises repeated URLs. A collection of distinct images will
  need more downloads and decodes.

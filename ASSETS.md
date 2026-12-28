# Asset provenance

## Asset policy

The gallery serves its bundled assets locally. Choose assets we can
redistribute in the repository and the npm package. This policy only
covers files we ship. Visitors keep their own photographs in local folders.

| Accepted source | How to document it |
| --- | --- |
| Original project artwork and models | Identify the source files and the [MIT license](LICENSE). Credit any reused textures separately. |
| CC0 models and textures | Link to the original asset and its CC0 dedication. |
| Public-domain artworks and reproductions | Record the collection, work, credit line and source of the public-domain designation, as in the [Monet exhibition](#starter-exhibition). |
| Scientific imagery | Credit the creator and data providers and link to the applicable reuse terms, as for NASA’s lunar map. |
| Fonts under the SIL Open Font License | Identify the typeface and include the copyright notice and license with the font. |
| Generated artwork | Identify the tool and available model information, link the output terms and state the license for the shipped file. See the [sky panorama](#sky-panorama). |

For each addition, list the shipped path, any conversions and the applicable
credits here. Keep required notices with the distributed files. Third-party
assets retain their own terms.

## Package size

The npm package has no fixed size cap. Revisit size if it causes problems
with downloads, installation or storage. Use `npm pack --dry-run` to inspect
the tarball and its contents. Editable Blender scenes and studio previews
stay in the repository.

## Third-party models, textures and type

| Asset | Source | License or reuse terms |
| --- | --- | --- |
| `public/assets/paving-color.jpg`, `paving-normal.jpg`, `paving-ao.jpg`, `paving-rough.jpg` | [PavingStones131](https://ambientcg.com/view?id=PavingStones131) — [ambientCG](https://ambientcg.com) | CC0 1.0 |
| `public/assets/rock-color.jpg`, `rock-normal.jpg`, `rock-ao.jpg` | [Rock035](https://ambientcg.com/view?id=Rock035) — [ambientCG](https://ambientcg.com) | CC0 1.0 |
| `public/assets/bark-color.jpg`, `bark-normal.jpg` | [Bark012](https://ambientcg.com/view?id=Bark012) — [ambientCG](https://ambientcg.com) | CC0 1.0 |
| `public/assets/lantern-slim.glb` | [Lantern](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Lantern) — Microsoft, via Khronos glTF Sample Assets | CC0 1.0 |
| `public/assets/isle-rock-1.glb` | [Rock 07](https://polyhaven.com/a/rock_07) — [Poly Haven](https://polyhaven.com) | CC0 1.0 |
| `public/assets/isle-rock-2.glb` | [Moon Rock 04](https://polyhaven.com/a/moon_rock_04) — [Poly Haven](https://polyhaven.com) | CC0 1.0 |
| `public/assets/isle-rock-3.glb` | [Moon Rock 01](https://polyhaven.com/a/moon_rock_01) — [Poly Haven](https://polyhaven.com) | CC0 1.0 |
| `public/assets/mossy-rock.webp`, `mossy-rock-normal.webp` | [Mossy Rock](https://polyhaven.com/a/mossy_rock) by Rob Tuytel, Poly Haven. 1K diffuse and OpenGL normal maps converted to WebP. | [CC0 1.0](https://polyhaven.com/license) |
| `public/assets/lroc-color.jpg` | [CGI Moon Kit](https://science.nasa.gov/svs/cgi-moon-kit/), Ernie Wright, NASA’s Scientific Visualization Studio. LROC WAC mosaic, NASA/GSFC/Arizona State University. | [NASA media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/) |
| `public/assets/cormorant-garamond.woff2` | [Cormorant Garamond](https://fontsource.org/fonts/cormorant-garamond), Latin variable font via Fontsource. Copyright 2015 the Cormorant Project Authors. | [SIL Open Font License 1.1](public/assets/cormorant-OFL.txt) |

Textures were downscaled (512–1024 px) and recompressed for the web; the
models were optimized with [glTF-Transform](https://gltf-transform.dev) —
the lantern to 512 px WebP textures (9.6 MB → 271 KB), the photoscanned
rocks simplified and compressed to 256 px WebP (≈ 2–6 MB → 60–112 KB
each, meshopt-encoded).

The mountain pines now use the original Blender kit described below. The
procedural trees remain as a load-failure fallback. Both use Bark012 above.

The sample photographs in `photos/` are generated procedurally by
`scripts/make-sample-photos.js` and are also CC0.

## Starter exhibition

The six Claude Monet paintings in `public/assets/monet/` come from the
[Art Institute of Chicago’s open access collection](https://www.artic.edu/open-access/open-access-images).
The museum identifies each work as public domain. The filenames use the
museum's object IDs. Each scan came from the [museum’s IIIF API](https://api.artic.edu/docs/#image-sizes)
at 3,000 pixels wide (`full/3000,/0/default.jpg`). FFmpeg encoded the
images as WebP at quality 89 without resizing. The README links directly
to these files and GitHub Pages copies them unchanged into `monet/`.

| File | Work by Claude Monet | Art Institute of Chicago credit |
| --- | --- | --- |
| `81545.webp` | [Stacks of Wheat (Sunset, Snow Effect)](https://www.artic.edu/artworks/81545) (1890–91) | Potter Palmer Collection |
| `16568.webp` | [Water Lilies](https://www.artic.edu/artworks/16568) (1906) | Mr. and Mrs. Martin A. Ryerson Collection |
| `14620.webp` | [Cliff Walk at Pourville](https://www.artic.edu/artworks/14620) (1882) | Mr. and Mrs. Lewis Larned Coburn Memorial Collection |
| `16584.webp` | [Houses of Parliament, London](https://www.artic.edu/artworks/16584) (1900–01) | Mr. and Mrs. Martin A. Ryerson Collection |
| `4783.webp` | [Poppy Field (Giverny)](https://www.artic.edu/artworks/4783) (1890–91) | Mr. and Mrs. W. W. Kimball Collection |
| `20545.webp` | [Rocks at Port-Goulphar, Belle-Île](https://www.artic.edu/artworks/20545) (1886) | Gift of Mr. and Mrs. Chauncey B. Borland |

## Gallery emblem

[`public/meridian.svg`](public/meridian.svg) is original project artwork
under the [MIT license](LICENSE). The browser tab, entrance, HUD, controls
and map use this same compass and winding path.

## Sky panorama

OpenAI’s built-in ImageGen tool (`image_gen`) generated the clouds and sky
for [`public/assets/afterglow.webp`](public/assets/afterglow.webp). The
original PNG’s C2PA record identifies ChatGPT and the GPT Image model
(`gpt-image`) without a more specific revision. The gallery ships a
2172 × 724 WebP, blends its ends, projects the Moon separately and uses
the sky for reflections.

Under OpenAI’s [Terms of Use](https://openai.com/policies/terms-of-use/)
and [Services Agreement §4](https://openai.com/policies/services-agreement/),
OpenAI assigns its rights in the output to the user or customer to the
extent the law permits. Other users may receive similar output. The
project distributes this panorama under the [MIT license](LICENSE) to
the extent it holds rights in the image.

<details>
<summary>Full generation prompt</summary>

Use case: stylized-concept. Create an ultra wide 3:1 panoramic sky environment texture for a high-end fantasy video game, 3840 by 1280. Pure sky only. A sweeping night sky high ABOVE the clouds, at magical deep blue hour, last afterglow of sunset below the horizon. High-fidelity painterly realism cinematic matte painting, sumptuous fine intricate cloud detail, vast serene and ethereal.

Composition: Landscape panorama, flat level horizon runs straight across 62% down the frame, from edge to edge. Bottom 38% is a seemingly infinite sea of fluffy sculpted clouds seen from above, banks of lavender-blue and cornflower blue in the shadows, bright peach pink and buttery apricot-gold rim lighting along their tops near the horizon. A very narrow luminous band of warm light at the horizon, with nothing protruding above. Top 62 percent is mostly open, dark midnight sapphire velvet sky at the top into deep ocean blue, cerulean to pale lavender towards the horizon. A wide luminous finely detailed ribbon of the Milky Way with countless pinprick stars and stardust wafts diagonally through the deep blue from the upper left across the top of the painting, ethereal wisps of teal/cyan and violet nebula and thin scattered cirrus streaks gently catching the pink light at the sides. Natural asymmetry. Dramatic but restrained. Sky extends all the way to edges, left and right edges match in color. Avoid the sun, no moon, no planets, no land or mountains or architecture, no objects or people or text, no border, no lens flares, no UI.

</details>

## Blender sky garden

[`assets/blender/sky-garden.blend`](assets/blender/sky-garden.blend) contains
the observatory, brass meridian, star dial, floating crag, trees, arch inlays,
pendant lights, footlights and two patches of bellflowers and grass.
`scripts/build-sky-garden.py` exports the named parts at their local origins to
`public/assets/sky-garden.glb` before spacing them apart in the editable file.
Keep the object names and vertex colors intact. `public/garden.js` assembles
the landmarks, instances the planting and adds moving water and paper lanterns.
If any required mesh is missing or invalid, the walk continues without the
garden. The [studio preview](assets/blender/sky-garden-preview.png) uses the
exported vertex colors. The script enlarges the trim, lights and flowers
for inspection after saving the metre-scale models.

## Blender sky landmarks

The striped balloon, windmill with separate sails and tree-lined aqueduct
are original [MIT-licensed](LICENSE) models. [The editable scene](assets/blender/sky-landmarks.blend)
and [4K studio render](assets/blender/sky-landmarks-preview.webp) were built
with Blender 5.3.1. Both sky kits use the mesh helpers in `scripts/sky_mesh.py`.
`scripts/build-sky-landmarks.py` exports the named meshes with vertex colors
to `public/assets/sky-landmarks.glb`. The browser adds the shared limestone
texture to the stonework and turns the sails around their hub.

## Original Blender props

`keeper-lantern.glb` and `gallery-plinth.glb` are original project assets,
covered by the repository MIT license. The pedestal and lantern footing
reuse the CC0 Rock035 textures listed above. The gallery now loads these
props; the older Khronos lantern remains bundled for provenance.

Editable sources and a studio preview are in `assets/blender/`. Rebuild with:

```sh
blender -b --python scripts/build-gallery-assets.py
```

The script exports meter-scale, Y-up GLBs, merges meshes by material, saves
editable `.blend` files, and renders `props-preview.png`. The lantern light
center is `(0.74, 1.95, 0)` in the app. Clones share geometry and materials;
segment disposal must not dispose those shared resources. Load failures use
the existing procedural props. The runtime models ship in `public/assets/`.

## Shared limestone surface

`limestone-color.png` and `limestone-roughness.png` are local derivatives of the
CC0 Rock035 image. `scripts/gallery-stone.py` preserves the mineral field,
regrades its albedo to warm limestone, and derives varied roughness. Broad
periodic variation tiles without a seam. The existing Rock035 normal map supplies
fine relief. Each map is 512 × 512; the two PNGs total approximately 615 KiB.
The helper also supplies consistent metre-scale UV projection to the kits.

## Blender architecture and paving

The arch and waygate have individual beveled stone courses, recessed slate,
and restrained brass inlay. Three corbel courses under each pier reach inward to
2.5 m from the path centre, overlapping the 2.8 m half-width of the causeway.
They remain below walking level. Labels and lantern sockets retain their original
positions. Both kits use the shared limestone surface.

The paving kit contains `curb-1` through `curb-3` and `flagstone-1` through
`flagstone-2`. Flags are approximately .90 × .12 × .965 m in runtime X/Y/Z.
Six columns and sixteen rows cover each 16 m segment, with staggered cross-joints,
narrow gaps, worn centre tones, and shared geometry/materials. Two instance
batches draw all 96 flags. Three additional batches draw the curbs. The underlying
ribbon is a recessed mortar bed; a failed kit load retains the old textured path.
A full tangent/side/up basis keeps both flags and curbs upright on slopes.

Flags receive shadows but do not cast into every point-light cube; default quality
gets joint contact from GTAO. Curbs and architecture cast and receive shadows.
Segment cleanup disposes instance buffers, never the shared prototypes.

## Blender mountain pines and islands

The three pines have irregular branch tiers, secondary twigs, directional needle
sprays, and small dark rounded inner crowns that remain legible when needles
become subpixel. Near and far geometry share the same branch/crown locations.
Needles are opaque geometry: no alpha sorting, additional textures, or shader
extensions. Bark reuses the CC0 Bark012 maps. Only the 280-triangle root mesh is
copied and fitted per tree; the rest is shared. Detail switches at 55 m (30 m in
low quality) with 15% hysteresis. Trees and fitted roots follow island bobbing.

The island kit contains three separately shaped masses: a broad mesa, an extended
prow, and a squat buttress. Distinct footprints, shear directions, and fracture
profiles replace the previous shared ring stack. Small edge bevels and weighted
normals preserve broad rock planes. Far meshes are reduced from each actual near
mesh, keeping its silhouette. Detail switches at 70 m (35 m in low quality) with
15% hysteresis. Only near meshes cast shadows at default quality; all levels
receive them. Attachment raycasts always sample the near geometry. Scanned rocks
serve as a fallback when the island kit is unavailable.

Preserve `pine-N-near-wood`, `pine-N-near-needles`, `pine-N-far-wood`,
`pine-N-far-needles`, `pine-N-roots`, `island-N-near`, and `island-N-far` names.
The loaders use those names to assemble shared detail levels.

## Frame inlays and existing props

`gallery-frame-corner.glb` is the original MIT-licensed brass leaf-and-diamond
inlay. Its geometry and material are shared. Four positive-scale, rotated
instances now draw all corners of each frame in **one draw call**, retaining
2,576 triangles per photo. Instance matrices and bounds update when the photo's
true dimensions arrive. Failed loading leaves the original molded frame.

Lantern and plinth source assets retain PR 24's patina vertex colors, material
roughness and stone UVs. Their GLBs are approximately 787 and 542 KiB respectively.
Lantern halo animation now scales the authored opacity instead of replacing it,
so the smaller default-quality halo survives flicker updates.

## Rebuild and inspect

Use Blender 5.2+ with its bundled MeshOptimizer exporter. Sources, studio scenes,
and refreshed previews are in `assets/blender/`; development sources do not ship
in the npm package. Rebuild the changed surface and kits in this order:

```sh
blender -b --python scripts/gallery-stone.py
blender -b --python scripts/build-gallery-architecture.py
blender -b --python scripts/build-gallery-paving.py
blender -b --python scripts/build-gallery-islands.py
blender -b --python scripts/build-gallery-pines.py
blender -b -noaudio --factory-startup --python-exit-code 1 --python scripts/build-sky-garden.py
blender -b --factory-startup --python-exit-code 1 --python scripts/build-sky-landmarks.py
```

To rebuild the unchanged lantern, plinth, and frame-inlay assets:

```sh
blender -b --python scripts/build-gallery-assets.py
```

Review the entrance at `?demo`, the first arch at `?demo&auto&s=24`, and the
later bends at `?auto&s=140`. Compare default quality with `&quality=low`.
`VISUAL-FIDELITY.md` records the earlier stone and pine kit measurements.

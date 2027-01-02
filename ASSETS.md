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

The twilight panoramas and lower cloud layer are original [MIT-licensed](LICENSE) renders.
[`scripts/build-sky.cpp`](scripts/build-sky.cpp) traces rays through a
three-dimensional cloud field and samples occlusion toward the setting sun
and the open sky. It draws the cirrus, galactic dust lanes and faint stars
from seeded noise and point samples. Each panorama covers 180° and wraps
twice around the dome. The Moon, aurora, mist and brighter stars remain
separate. The browser samples the panorama once per visible sky fragment.

| Shipped file | Dimensions | Use |
| --- | --- | --- |
| `public/assets/twilight-4k.webp` | 4096 × 1664 | Default through 2560 × 1440 physical pixels or when limited by the GPU |
| `public/assets/twilight-8k.webp` | 8192 × 3328 | Larger drawing buffers on devices that support 8192-pixel textures |
| `public/assets/clouds.webp` | 3072 × 3072 | View down through the mist on hardware that supports the tile at default quality |

The overhead cloud tile uses an orthographic projection of the same cloud
simulation. Its edges wrap in both directions. The renderer moves the
clouds in world space beneath the bridge and fades them into the distant
panorama. The low setting skips this download.

The 8K master is rendered at native resolution. The smaller version is
filtered in linear light. Rebuild with a C++17 compiler and ImageMagick 7
with WebP support. OpenMP speeds up the render and is optional.

```sh
build=$(mktemp -d)
g++ -std=c++17 -O3 -ffast-math -march=native -fopenmp scripts/build-sky.cpp -o "$build/sky"
"$build/sky" > "$build/sky.ppm"
magick "$build/sky.ppm" -quality 94 public/assets/twilight-8k.webp
magick "$build/sky.ppm" -colorspace RGB -resize 50% -colorspace sRGB -quality 95 public/assets/twilight-4k.webp
"$build/sky" --clouds > "$build/clouds.ppm"
magick "$build/clouds.ppm" -quality 92 public/assets/clouds.webp
```

### Original loading and low-quality sky

OpenAI’s built-in ImageGen tool (`image_gen`) generated the clouds and sky
for [`public/assets/afterglow.webp`](public/assets/afterglow.webp). The
original PNG’s C2PA record identifies ChatGPT and the GPT Image model
(`gpt-image`) without a more specific revision. The gallery ships a
2172 × 724 WebP, blends its ends, projects the Moon separately and uses
the sky for reflections.

The loading screen and low quality use this image. It also serves as
the fallback when the device cannot display a 4K texture or neither
twilight panorama loads.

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

## Procedural detail maps

`scripts/build-detail.mjs` generates two original [MIT-licensed](LICENSE)
linear data textures from seeded noise. Rebuild both with ImageMagick 7
and `node scripts/build-detail.mjs`.

| Shipped file | Size | Contents |
| --- | --- | --- |
| `public/assets/foundry.webp` | 1024 × 1024 | Pits and scuffs, roughness and oxidation in lossless RGB |
| `public/assets/walnut.webp` | 1024 × 1024 | Grain and pore detail for color and relief, running along V |

`public/finishes.js` uses the foundry map on metal at a scale of 56 cm per
tile on the new props. The same noise provides subtle surface variation
on frosted glass, flowers, grass, balloon cloth and sails. The browser
applies these finishes to the shared materials before instancing.

## Blender sky garden

[`assets/blender/sky-garden.blend`](assets/blender/sky-garden.blend) contains
the observatory, brass meridian, star dial, floating crag, trees, arch inlays,
pendant lights, footlights, low rosettes and two patches of bellflowers and grass.
The observatory's telescope projects through an opening in the copper dome.
The dome, finder scope and armillary sphere share the `meridian` mesh.
`scripts/sky_dial.py` builds the compass jewels and the star dial. Keep
the wheel centred at its own origin in the export. The browser mounts
`orbit-wheel` 7.2 m above the stone drum's origin and turns it around
the local X axis inside the fixed `orbit` ring. The hour lights and
central jewel share `orbit-star`.
The arch's moon phases, stars and pendant lights are separate from its stone
so the arch can stand on its own if the garden kit fails to load.
`scripts/meadow.py` builds the folded leaves, seed heads, flower stems,
buds and lobed bells. Each patch has a matching set of `far-` meshes
with fewer profile samples and no individual stamens. The distant bells
retain five lobes and share the same stem positions and wind pivots.
A flowering patch uses 19,230 triangles nearby and 3,174 at distance or
in low quality. The groundcover adds 1,080 or 180 triangles per patch. The `footlight`
and `far-footlight` bodies share the `shade` insert. Keep the flange at
local Y = 0 and the centre of the diffuser at Y = 0.635 m in glTF.
The short tenon below the flange fits into the stone seat.

`scripts/build-sky-garden.py` exports the named parts at their local origins to
`public/assets/sky-garden.glb` before spacing them apart in the editable file.
Keep the object names and vertex colors intact. `public/garden.js` assembles
the landmarks, instances the planting and adds moving water.
If any required mesh is missing or invalid, the walk continues without the
garden. The [studio preview](assets/blender/sky-garden-preview.png) uses the
exported vertex colors. The script enlarges the trim, lights and flowers
for inspection after saving the metre-scale models.

## Floating paper lanterns

`public/lanterns.js` builds the original lantern meshes in the browser.
The close model uses 1,818 triangles for the folded paper, reed hoop,
crossed supports, fuel cup and flame. The distant shell uses 208.
The shader draws the compass print, seams and bindings and samples a
shared 128 × 128 grain texture generated from a fixed seed. The lanterns
remain available if the garden kit fails to load.

## Vegetation and wind

Keep custom attributes enabled when exporting the sky garden, landmarks
and islands. `Mesh.bend` in `scripts/sky_mesh.py` assigns the vertices added
since the last call to a single plant. `_PIVOT` is its root in local glTF
coordinates (Y up, metres). `_FLEX` is the bend in radians at unit wind
strength. It is zero at the base and negative for hanging ivy. Buds and
flowers share the bend of their attachment point, including the stamens.
Both meadow detail levels need identical roots to keep gusts in phase.

`public/wind.js` supplies the same attributes for individual pines, grass
tufts and hanging roots at load time. Pine trunks and needles share a pivot.
The separate roots fitted to the rock stay fixed. Plants without these
attributes remain still.

## Blender sky landmarks

The striped balloon, windmill with separate sails and tree-lined aqueduct
are original [MIT-licensed](LICENSE) models. [The editable scene](assets/blender/sky-landmarks.blend)
and [4K studio render](assets/blender/sky-landmarks-preview.webp) were built
with Blender 5.3.1. Both sky kits use the mesh helpers in `scripts/sky_mesh.py`.
`scripts/build-sky-landmarks.py` exports the named meshes with vertex colors
to `public/assets/sky-landmarks.glb`. The browser turns the sails around the
hub at (0, 7.8, 3.4) in glTF coordinates. The planting leaves room for the
blades below the balcony. `test/garden.test.js` checks the full sweep.
`scripts/sky_balloon.py` builds the woven basket and bindings, skids,
burner and four lamps. The `basket` and `basket-metal` meshes retain
their surface materials. The browser lights the flame and lamp glass
from vertex colours on `burner`.

Both sky kits use `scripts/sky_masonry.py` for staggered stonework, recessed
windows and standing-seam roofs. The browser applies limestone color,
roughness and relief to the masonry. The roofs and fittings use the
foundry map on `meridian`, `mill-copper` and `aqueduct-copper`.

Both kits use `scripts/sky_islands.py` to build the basalt cliffs, firs,
shrubs and trailing ivy. Keep the rock and vegetation meshes separate so
the browser can apply the Mossy Rock maps to the cliffs and backlight the
foliage. The observatory and star dial share `crag` and `grove`. The mill
and aqueduct use matching pairs with `mill-` and `aqueduct-` prefixes.

The garden builder cuts two spillways into the cliff and exports
`mainOutlet` and `sideOutlet` as glTF extras on `crag`. Keep custom
properties enabled when re-exporting. Each array contains 17 quadratic
curves across a channel. Each curve stores its start, control point and
lip as three XYZ triples in glTF coordinates. `public/waterfall.js`
samples those curves to build both falls. The Blender preview shows
the stone channels. The moving water appears in the browser.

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

The arch has 19 moulded wedges backed by a continuous mortar bed.
Each cut stone gets its own texture offset. The waygate has a recessed
inscription panel on each face and an open lantern bay over each pier.
Both models share the limestone and lichen maps at runtime. The Blender
files include the limestone maps for editing. Three corbel courses reach inward to
2.5 m from the path centre, overlapping the 2.8 m half-width of the causeway.
They remain below walking level. Keep the labels at Z ±0.52 m and the
lantern light centres at X ±3.5 m, Y 4.19 m in glTF coordinates.

`public/causeway.js` builds the vaults and stepped foundations along the
path at runtime. The dressed blocks use the arch's limestone finish.
The fractured underside uses the island's Mossy Rock maps. Each slab
sits 7 cm below the centre of the road at the exhibit and stays level
across its full width, including on a climb. The same slab fits the
procedural plinth if the model fails to load.

The paving kit contains `curb-1` through `curb-3` and `flagstone-1` through
`flagstone-2`. Source flags measure approximately .90 × .12 × .965 m in X/Y/Z.
`public/borders.js` scales each stone to the curve and slope of its course.
Two instance batches draw all 96 flags in six columns with staggered joints.
Three batches draw 24 curbs, with one whole stone under each footlight.
The space between flags and curbs holds two 46 cm planting beds. The soil
reuses the Mossy Rock maps with a finer, rotated projection. The underlying
mortar ribbon retains the original paving texture if the kit fails to load.

Flags receive shadows but do not cast into every point-light cube; default quality
gets joint contact from GTAO. Curbs and architecture cast and receive shadows.
Segment cleanup disposes instance buffers, never the shared prototypes.

## Blender mountain pines and islands

The three pines have irregular branch tiers, secondary twigs, directional needle
sprays, and small dark rounded inner crowns that remain legible when needles
become subpixel. Near and far geometry share the same branch/crown locations.
Needles are opaque geometry and share the garden's backlighting treatment.
Bark reuses the CC0 Bark012 maps. Only the 280-triangle root mesh is
copied and fitted per tree. All other geometry is shared. Pines blend to
the simpler mesh over the last 16% of their 55 m detail range (30 m in
low quality). Trees and fitted roots follow island bobbing.

The island kit contains three separately shaped masses: a broad mesa, an extended
prow, and a squat buttress. Distinct footprints, shear directions, and fracture
profiles distinguish the three designs. The builder subdivides each beveled
mass and displaces the rock at two scales before projecting the stone UVs.
It casts rays onto the displaced rims to plant shrubs and ivy. Each near
island uses 6,992–7,724 triangles of rock and 2,112–2,180 of vegetation.
The far meshes preserve the silhouette in 594–656 triangles and omit the
rim plants. Islands use the same 16% blend as the pines, ending at
70 m (35 m in low quality).
Only near rocks cast shadows at default quality. Both levels receive them.
Attachment raycasts always sample the near rock. Scanned rocks serve as a
fallback when the island kit is unavailable.

Preserve `pine-N-near-wood`, `pine-N-near-needles`, `pine-N-far-wood`,
`pine-N-far-needles`, `pine-N-roots`, `island-N-near`, `island-N-growth`,
and `island-N-far` names.
The loaders use those names to assemble shared detail levels.

## Frame inlays and existing props

`gallery-frame-corner.glb` is an original MIT-licensed laurel and diamond
inlay. Four rotated instances share one draw call and use 3,632 triangles
per photo. The stepped frame profile, instance matrices and bounds update
when the photo dimensions arrive. The molding works without the inlay.

`public/frames.js` builds the gilded molding around the original image
opening and fits walnut boards into the back. A crossbar spans the easel
posts even for narrow portraits. Corner straps and a compass rose fasten
to the reverse. Each plaque has a shared beveled brass surround and an
opaque enamel face. A single title mask supplies the incised relief and
gold lettering, using the gallery's Cormorant typeface.

The lantern has a vented hood, a joined scroll, panel guards and cylindrical
UVs on the glass for the emissive gradient. The plinth has tapered slate
panels, compass inlays and two supports behind the label. Both props retain
their vertex shading and use a separate UV scale for the stonework.

## Rebuild and inspect

The latest rebuild used Blender 5.3.1 with its bundled MeshOptimizer exporter.
The editable scenes and studio previews in `assets/blender/` stay out of
the npm package. Run the following commands in order to rebuild the kits.

```sh
node scripts/build-detail.mjs
blender -b --python scripts/gallery-stone.py
blender -b --factory-startup --python scripts/build-gallery-assets.py
blender -b --python scripts/build-gallery-architecture.py
blender -b --python scripts/build-gallery-paving.py
blender -b --python scripts/build-gallery-islands.py
blender -b --python scripts/build-gallery-pines.py
blender -b -noaudio --factory-startup --python-exit-code 1 --python scripts/build-sky-garden.py
blender -b --factory-startup --python-exit-code 1 --python scripts/build-sky-landmarks.py
```

Review the entrance at `?demo`, the first arch at `?demo&auto&s=24`, and the
later bends at `?auto&s=140`. Compare default quality with `&quality=low`.
`VISUAL-FIDELITY.md` records the earlier stone and pine kit measurements.

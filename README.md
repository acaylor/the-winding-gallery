<div align="center">

# 🏮 The Winding Gallery

**Your photographs, hung along an endless winding sky-path.**

A fantasy 3D photo gallery in the browser. Point it at any directory of
photos and walk a lantern-lit flagstone causeway among floating
islands — every photograph becomes a gold-framed *plate* on its own
plinth, lit by lanterns and fireflies, with a brass plaque bearing its
name. The path winds and climbs forever, cycling through your collection
as you go.

**[✦ Visit the gallery's official site ✦](https://acaylor.github.io/the-winding-gallery/)**

[![CI](https://github.com/acaylor/the-winding-gallery/actions/workflows/ci.yml/badge.svg)](https://github.com/acaylor/the-winding-gallery/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/the-winding-gallery?color=6e9b46&label=npm&logo=npm)](https://www.npmjs.com/package/the-winding-gallery)
[![License: MIT](https://img.shields.io/badge/License-MIT-e0b64a.svg)](LICENSE)
![Node](https://img.shields.io/badge/node-26%20LTS-339933?logo=node.js&logoColor=white)
![pnpm](https://img.shields.io/badge/pnpm-12-f69220?logo=pnpm&logoColor=white)
![Three.js](https://img.shields.io/badge/three.js-r187-8b5cf6)

<a href="https://acaylor.github.io/the-winding-gallery/screenshots/the-path.jpg"><img src="https://acaylor.github.io/the-winding-gallery/screenshots/the-path.jpg" alt="A balloon and a floating windmill flank the bridge beside Monet’s Water Lilies" width="820"></a>

</div>

---

## ✨ What is this?

A sibling of [agent-hollow](https://github.com/acaylor/agent-hollow)'s
night realm — a small local web app that turns a folder of photos into a
place you can *walk through*:

- **Every photo → a plate.** Gold-framed, standing on a stone plinth,
  softly aglow in the dark, with a plaque bearing its filename.
- **An endless path.** The causeway is generated ahead of you and
  dissolved behind you, winding and gently climbing forever. When the
  collection runs out, it begins again — the gallery never ends.
- **Above the clouds.** Watch striped balloons drift past the observatory
  and windmills turn on floating islands. Follow the bellflowers past
  waterfalls and arched aqueducts. The Blender models, sky, lunar map
  and lettering all load locally.
- **Wings & waygates.** Subfolders become *wings* of the gallery: each
  hangs together on the path, announced by a stone waygate carved with
  its name. Press **M** for the Wayfarer's Map and step to any wing.

## 🖼️ Gallery

| Walking the path | Beholding a plate |
| --- | --- |
| <a href="https://acaylor.github.io/the-winding-gallery/screenshots/lantern.jpg"><img src="https://acaylor.github.io/the-winding-gallery/screenshots/lantern.jpg" alt="A lantern beside the bridge overlooks the floating observatory" width="400"></a> | <a href="https://acaylor.github.io/the-winding-gallery/screenshots/behold.jpg"><img src="https://acaylor.github.io/the-winding-gallery/screenshots/behold.jpg" alt="Monet’s Water Lilies with its title and plate number below the frame" width="400"></a> |

<div align="center">
<a href="https://acaylor.github.io/the-winding-gallery/screenshots/veil.jpg"><img src="https://acaylor.github.io/the-winding-gallery/screenshots/veil.jpg" alt="The Monet exhibition entrance above the clouds, with options to walk or take a guided tour" width="640"></a>
</div>

### Claude Monet · Starter exhibition

Select a painting to open the same 3,000-pixel scan used in the gallery.
[View the exhibition on the project site](https://acaylor.github.io/the-winding-gallery/#monet)
or see the [Art Institute of Chicago credits](ASSETS.md#starter-exhibition).

<div align="center">
  <a href="public/assets/monet/81545.webp"><img src="public/assets/monet/81545.webp" width="31%" alt="Stacks of Wheat (Sunset, Snow Effect), 1890–91"></a>
  <a href="public/assets/monet/16568.webp"><img src="public/assets/monet/16568.webp" width="31%" alt="Water Lilies, 1906"></a>
  <a href="public/assets/monet/14620.webp"><img src="public/assets/monet/14620.webp" width="31%" alt="Cliff Walk at Pourville, 1882"></a>
  <br>
  <a href="public/assets/monet/16584.webp"><img src="public/assets/monet/16584.webp" width="31%" alt="Houses of Parliament, London, 1900–01"></a>
  <a href="public/assets/monet/4783.webp"><img src="public/assets/monet/4783.webp" width="31%" alt="Poppy Field (Giverny), 1890–91"></a>
  <a href="public/assets/monet/20545.webp"><img src="public/assets/monet/20545.webp" width="31%" alt="Rocks at Port-Goulphar, Belle-Île, 1886"></a>
</div>

## 🚀 Quick start

Requires Node ≥ 22 — **Node 26 LTS recommended** (`.node-version` is set
for fnm/asdf/mise). Development uses [pnpm](https://pnpm.io).

```sh
pnpm install

# explore the built-in Monet exhibition on a fresh install
pnpm start

# hang your own photographs (jpg, png, webp, gif, avif, bmp — scanned recursively)
pnpm start -- ~/Pictures/landscapes

# …or conjure 8 procedural sample plates first and use those
pnpm run samples
pnpm start
```

Open **http://localhost:4173** and choose **Enter gallery** or **Take a guided tour**.
Use a browser with WebGL 2. The gallery automatically reduces effects
when the graphics device cannot render the full lighting passes. If
movement feels slow, you can also [choose reduced effects](http://localhost:4173/?quality=low).
With no directory argument, the server looks for `photos/`. If that folder
is missing, it shows six Monet paintings from the Art Institute of Chicago.
Open [the starter exhibition](http://localhost:4173/?demo) at any time with
`?demo`. Your own photos stay separate.

Or install globally and point it anywhere:

```sh
npm i -g the-winding-gallery
winding-gallery ~/Pictures/landscapes --port=4173
```

## 🚶 Walking the path

| Input | Action |
| --- | --- |
| **Click** | take hold of the view (pointer lock) |
| **W A S D** / arrows | walk with or without pointer lock · **Shift** to hurry |
| **Mouse** | look around |
| **Scroll** | glide along the path — works even without clicking in |
| **Swipe** | glide forward or back, or drag sideways to turn |
| **Tap a photo** | see the image up close, then tap to return |
| **E** or **Click** on a plate | behold it — the view flies up close, with its name and number |
| **Esc** / **E** / click | return to the path |
| **T** | the **Keeper's Tour** — a wisp leads a self-playing exhibition, plate to plate; any key hands the path back to you |
| **M** | the **Wayfarer's Map** — every wing of the gallery, one step away |
| **H** | toggle the hints |

## ⚙️ How it works

- A tiny zero-dependency Node server (`server.js`) scans the photo
  directory (up to 6 levels deep, 5 000 images) and serves the app;
  Three.js is the only npm dependency, served straight from
  `node_modules` — **no build step**.
- The path is a heading integrated over gentle overlapping sine
  curvatures (`public/gallery-math.js`), so it wanders and climbs forever
  with broad local turns. Segments of causeway — flagstones, curbs,
  plinths, lanterns, arches, drifting rocks — are built ahead of you and
  dissolved behind you.
- The gallery renders up to **5120 × 2880** at default quality. Larger
  displays use an 8K panorama of the cloud deck and Milky Way. Nearby and
  inspected plates use up to 4096 pixels on the long edge, limited by the
  original image and your graphics hardware. Repeated frames share
  previews of up to 1536 pixels that are released as you walk away.
- A missing or unreadable image shows **Photo unavailable**. The guided
  tour skips that frame. After replacing the file, reload the gallery
  to rescan the folder.
- [ASSETS.md](ASSETS.md#asset-policy) covers the asset policy, credits,
  licenses and Blender rebuild commands.

## 🧪 Development

```sh
pnpm test          # node --test: path math, server API, PNG conjurer
```

Handy query params: `?auto` skips the entrance veil, `?s=120` starts
120 m down the path, `?yaw=45` turns the starting view, `?behold` flies
to the nearest plate, `?tour` starts the Keeper's Tour — pair it with
`?auto` for a kiosk/TV slideshow. `?quality=low` skips bloom, shadows,
ambient occlusion, the film grade and the mist sea for modest machines.
It also renders at up to 2560 × 1440 and loads full photo detail only when
you inspect a plate. `window.__winding()` reports walker state for tooling.

Releases: CI runs the tests on every push. Tag `vX.Y.Z-rc.N` from a PR
branch to stage a prerelease on the npm **`next`** dist-tag; tag
`vX.Y.Z` from `main` to release to `latest` — both via
[trusted publishing](https://docs.npmjs.com/trusted-publishers/) (OIDC),
no tokens, provenance attested. Release notes come from
[CHANGELOG.md](CHANGELOG.md) (Keep a Changelog — a stable tag **fails to
publish** without its section). The website deploys to GitHub Pages on
every push to `main` that touches the app or the site: the workflow boots
the gallery, captures every screenshot fresh from the code being deployed
(`scripts/capture-site-shots.mjs`), and ships `docs/`, the six Monet scans
and the 4K captures together. Screenshots stay out of the repository.

More reading: [ARCHITECTURE.md](ARCHITECTURE.md) — the tech stack and how
the pieces fit · [MILESTONES.md](MILESTONES.md) — the development
chronicle and its lessons · [CHANGELOG.md](CHANGELOG.md) — what shipped
when.

## 📜 License

The code and original project artwork use the [MIT license](LICENSE).
[ASSETS.md](ASSETS.md) lists credits and terms for the CC0 models and
textures, public-domain paintings, NASA imagery, font and generated sky.

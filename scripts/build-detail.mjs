// Periodic, linear data map for cast metal and other finishes. Rebuild with
// node scripts/build-detail.mjs (ImageMagick 7 with WebP support).
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { seededRand } from '../public/gallery-math.js';

const rand = seededRand(3176380652);
const byte = v => Math.round(255 * Math.max(0, Math.min(1, v)));
const mix = (a, b, t) => a + (b - a) * t;
const fade = t => t * t * (3 - 2 * t);
const magick = promisify(execFile);
function tile(name, n, data, format, options) {
  const out = fileURLToPath(new URL('../public/assets/' + name + '.webp', import.meta.url));
  const task = magick('magick', ['-size', n+'x'+n, '-depth', '8', format+':-', ...options, out]);
  task.child.stdin.end(data);
  return task;
}

// Independent octaves with wrapping lattice indices on both axes.
function field(n, octaves, gain, stretch = 1) {
  const layers = Array.from({ length: octaves }, (_, i) => {
    const width = n << i;
    const height = width / stretch;
    const values = Float32Array.from({ length: width * height }, () => rand() - .5);
    const weight = gain ** i;
    return (u, v) => {
      const x = u * width, y = v * height;
      const a = Math.floor(x), b = Math.floor(y);
      const s = fade(x - a), t = fade(y - b);
      const l = a & (width - 1), r = (a + 1) & (width - 1);
      const top = (b & (height - 1)) * width, bottom = ((b + 1) & (height - 1)) * width;
      return mix(mix(values[top + l], values[top + r], s),
        mix(values[bottom + l], values[bottom + r], s), t) * weight;
    };
  });
  return (u, v) => {
    let f = 0;
    for (const layer of layers) f += layer(u, v);
    return f;
  };
}

function foundry(n) {
  const rgb = Buffer.alloc(3 * n * n);
  const stain = field(8, 7, .79), grain = field(128, 4, .87);
  const scuffs = new Float32Array(n * n);
  for (let i = 0; i < 3400; i++) {
    const a = rand() * Math.PI, x = rand() * n, y = rand() * n;
    const length = 1 + 53 * rand() ** 4, depth = rand();
    for (let j = 0; j < length; j++) {
      const u = Math.floor(x + j * Math.cos(a)) & (n - 1);
      const v = Math.floor(y + j * Math.sin(a)) & (n - 1);
      scuffs[u + v * n] = depth * Math.sin(j * Math.PI / length);
    }
  }
  for (let i = 0; i < n*n; i++) {
    const u = i % n / n, v = Math.floor(i / n) / n;
    const grit = grain(u, v), mark = scuffs[i];
    const oxide = stain(u, v) + .41 * grit;
    rgb[i*3] = byte(.5 + .38 * grit - .48 * mark); // pits and scratches
    rgb[i*3 + 1] = byte(.67 + .32 * oxide + .17 * grit); // roughness
    rgb[i*3 + 2] = byte(.39 + .59 * oxide - .48 * mark); // patina
  }
  // Six bits suffice for the small variations in relief and roughness.
  for (let i = 0; i < rgb.length; i++) rgb[i] = (rgb[i] & 252) + 2;
  return tile('foundry', n, rgb, 'rgb', ['-define', 'webp:lossless=true']);
}

// Quarter-sawn walnut. Long fibres wander around the darker latewood
// bands. Grain runs along V on each board and along the four mitres.
function walnut(n) {
  const pixels = Buffer.alloc(n*n);
  const warp = field(4, 5, .48), rings = field(64, 3, .68, 16);
  const figure = field(8, 4, .67), fibre = field(256, 3, .73, 8);
  for (let i = 0; i < pixels.length; i++) {
    const u = i % n / n, v = Math.floor(i/n) / n;
    const x = u + .061*warp(u, v) + .012*figure(u,v);
    const band = Math.sin(2*Math.PI*(36*x + .24*rings(x, v)));
    const pore = fibre(x, v);
    const value = .51 + .25*figure(x, v) + .17*rings(x, v)
      - .15*(.5+.5*band)**4 + .24*pore + .054*(rand()-.5);
    pixels[i] = byte(value);
  }
  return tile('walnut', n, pixels, 'gray', ['-quality', '93']);
}

await foundry(1024);
await walnut(1024);

// The Winding Gallery — tiny local server.
// Usage:  node server.js [photo-directory]
//         node server.js --dir=~/Pictures/landscapes --port=4173
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { pipeline } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { groupWings } from './public/gallery-math.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const STARTER_DIR = path.join(PUBLIC, 'assets', 'monet');
// Art Institute of Chicago object IDs double as the local filenames.
const MONET = [
  [81545, 'Stacks of Wheat (Sunset, Snow Effect)', '1890–91'],
  [16568, 'Water Lilies', '1906'],
  [14620, 'Cliff Walk at Pourville', '1882'],
  [16584, 'Houses of Parliament, London', '1900–01'],
  [4783, 'Poppy Field (Giverny)', '1890–91'],
  [20545, 'Rocks at Port-Goulphar, Belle-Île', '1886'],
].map(([id, name, year]) => ({
  name, year, artist: 'Claude Monet', src: `/assets/monet/${id}.webp`, wing: '',
}));
// Resolve three through Node's module resolution — when this package is
// installed from npm, three is hoisted to a *sibling* node_modules, not
// nested inside ours, so a hardcoded ROOT/node_modules path would miss it.
const THREE_BUILD = path.dirname(createRequire(import.meta.url).resolve('three'));
const THREE_ADDONS = path.join(THREE_BUILD, '..', 'examples', 'jsm');

export const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.bmp']);
export const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
};

export function expandHome(p) {
  return p.startsWith('~') ? path.join(os.homedir(), p.slice(1)) : p;
}

// Recursively collect images under `dir` (sorted, dotfiles skipped).
export async function scanPhotos(dir, base = dir, depth = 0, out = []) {
  if (depth > 6 || out.length >= 5000) return out;
  let entries;
  try {
    entries = await fsp.readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  for (const e of entries) {
    if (out.length >= 5000) break;
    if (e.name.startsWith('.')) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules') continue;
      await scanPhotos(full, base, depth + 1, out);
    } else if (e.isFile() && IMAGE_EXTS.has(path.extname(e.name).toLowerCase())) {
      const rel = path.relative(base, full);
      const parts = rel.split(path.sep);
      out.push({
        name: path.basename(e.name, path.extname(e.name)),
        src: '/photos/' + parts.map(encodeURIComponent).join('/'),
        // the wing this photo hangs in: its top-level subdirectory ('' = root)
        wing: parts.length > 1 ? parts[0] : '',
      });
    }
  }
  return out;
}

// Resolve a URL sub-path safely inside a root directory (no traversal).
export function safeJoin(root, urlSubPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlSubPath);
    if (decoded.includes('\0')) return null;
  } catch {
    return null;
  }
  const resolved = path.resolve(root, '.' + path.sep + decoded);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) return null;
  return resolved;
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, headers);
  res.end(body);
}

function streamFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME[ext] || 'application/octet-stream';
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) return send(res, 404, 'Not found');
    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': stat.size,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'max-age=3600',
    });
    pipeline(fs.createReadStream(filePath), res, () => {});
  });
}

// Build (but do not start) the gallery's HTTP server.
export function createGalleryServer(photoDir) {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const p = url.pathname;

    if (p === '/api/photos') {
      // group into contiguous wings so subfolders hang together on the path
      const demo = photoDir === STARTER_DIR || url.searchParams.has('demo');
      const { photos, wings } = groupWings(demo ? MONET : await scanPhotos(photoDir));
      return send(res, 200, JSON.stringify({ dir: photoDir, photos, wings }), {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-cache',
      });
    }

    if (p.startsWith('/photos/')) {
      const file = safeJoin(photoDir, p.slice('/photos/'.length));
      if (!file) return send(res, 403, 'Forbidden');
      return streamFile(res, file);
    }

    if (p.startsWith('/vendor/three/')) {
      const file = safeJoin(THREE_BUILD, p.slice('/vendor/three/'.length));
      if (!file) return send(res, 403, 'Forbidden');
      return streamFile(res, file);
    }

    if (p.startsWith('/vendor/three-addons/')) {
      const file = safeJoin(THREE_ADDONS, p.slice('/vendor/three-addons/'.length));
      if (!file) return send(res, 403, 'Forbidden');
      return streamFile(res, file);
    }

    const file = safeJoin(PUBLIC, p === '/' ? 'index.html' : p.slice(1));
    if (!file) return send(res, 403, 'Forbidden');
    return streamFile(res, file);
  });
}

// Parse argv, start the server, print the welcome. Used by bin/cli.js.
export function startFromArgv(argv = process.argv.slice(2)) {
  let photoDir = path.join(process.cwd(), 'photos');
  if (!fs.existsSync(photoDir)) photoDir = path.join(ROOT, 'photos');
  if (!fs.existsSync(photoDir)) photoDir = STARTER_DIR;
  let port = Number(process.env.PORT) || 4173;
  for (const arg of argv) {
    if (arg.startsWith('--dir=')) photoDir = arg.slice(6);
    else if (arg.startsWith('--port=')) port = Number(arg.slice(7));
    else if (!arg.startsWith('-')) photoDir = arg;
  }
  photoDir = path.resolve(expandHome(photoDir));

  const server = createGalleryServer(photoDir);
  server.listen(port, () => {
    console.log('');
    console.log('  ✦ The Winding Gallery');
    console.log(`    path:    http://localhost:${server.address().port}`);
    console.log(`    photos:  ${photoDir === STARTER_DIR ? 'Claude Monet · starter exhibition' : photoDir}`);
    if (!fs.existsSync(photoDir)) {
      console.log('    (that directory does not exist yet — run `npm run samples`');
      console.log('     to conjure placeholder plates, or pass your own directory:');
      console.log('     `winding-gallery ~/Pictures/landscapes`)');
    }
    console.log('');
  });
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startFromArgv();
}

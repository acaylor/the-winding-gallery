// The Winding Gallery — tiny local server.
// Usage:  node server.js [photo-directory]
//         node server.js --dir=~/Pictures/landscapes --port=4173
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { pipeline } from 'node:stream/promises';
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
const MAX_DEPTH = 6;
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
  if (depth > MAX_DEPTH || out.length >= 5000) return out;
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

// Match the scanner's exclusions on direct photo requests as well. The
// selected directory may itself be a link, but we never scan linked entries.
async function resolvePhoto(root, file) {
  const relative = path.relative(root, file);
  const parts = relative.split(path.sep);
  if (parts.length > MAX_DEPTH + 1 || parts.some(p => p.startsWith('.') || p === 'node_modules') ||
      !IMAGE_EXTS.has(path.extname(file).toLowerCase())) return null;
  try {
    const [base, resolved] = await Promise.all([fsp.realpath(root), fsp.realpath(file)]);
    return path.relative(base, resolved) === relative ? resolved : null;
  } catch {
    return null;
  }
}

async function streamFile(req, res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME[ext] || 'application/octet-stream';
  let file;
  try {
    // A listed file can be unreadable. Open it before returning a 200 or
    // validating a cached copy. Avoid blocking on a pipe named like a photo.
    file = await fsp.open(filePath, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
    const stat = await file.stat();
    if (!stat.isFile()) return send(res, 404, 'Not found');
    // Asset URLs survive package upgrades. Revalidate them and users' photos
    // on reuse, without sending the same large image or model twice.
    const etag = `W/"${stat.ino}-${stat.size}-${stat.mtimeMs}"`;
    const cache = { 'Cache-Control': 'private, no-cache', ETag: etag };
    const matches = req.headers['if-none-match']?.split(',').some(value =>
      value.trim() === '*' || value.trim().replace(/^W\//, '') === etag.slice(2));
    if (matches && (req.method === 'GET' || req.method === 'HEAD')) return send(res, 304, null, cache);
    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': stat.size,
      ...cache,
    });
    if (req.method === 'HEAD') return res.end();
    await pipeline(file.createReadStream({ autoClose: false }), res);
  } catch (error) {
    // A transfer interrupted after the headers will be retried by the client.
    if (res.headersSent || res.destroyed) return;
    if (error.code === 'EACCES' || error.code === 'EPERM') return send(res, 403, 'Forbidden');
    if (['ENOENT', 'ENOTDIR', 'EISDIR'].includes(error.code)) return send(res, 404, 'Not found');
    send(res, 500, 'Could not read file');
  } finally {
    await file?.close();
  }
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
      const photo = await resolvePhoto(photoDir, file);
      return photo ? streamFile(req, res, photo) : send(res, 404, 'Not found');
    }

    if (p.startsWith('/vendor/three/')) {
      const file = safeJoin(THREE_BUILD, p.slice('/vendor/three/'.length));
      if (!file) return send(res, 403, 'Forbidden');
      return streamFile(req, res, file);
    }

    if (p.startsWith('/vendor/three-addons/')) {
      const file = safeJoin(THREE_ADDONS, p.slice('/vendor/three-addons/'.length));
      if (!file) return send(res, 403, 'Forbidden');
      return streamFile(req, res, file);
    }

    const file = safeJoin(PUBLIC, p === '/' ? 'index.html' : p.slice(1));
    if (!file) return send(res, 403, 'Forbidden');
    return streamFile(req, res, file);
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
      console.log('    That directory does not exist yet. Add photos there and reload,');
      console.log(`    or visit the starter exhibition at http://localhost:${server.address().port}/?demo`);
    }
    console.log('');
  });
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startFromArgv();
}

// All occurrences of a photograph share a walking texture. Only the nearest
// plate or the one being inspected needs a second, full-detail bitmap.
import * as THREE from 'three';

const MAX_RETRY_DELAY = 15000;

// Frames extend beyond the photo streaming range. Count only the requested
// photos and inspect the current bitmap, as dimensions survive a cache eviction.
export function photoProgress(segments, inspected) {
  let requested = 0, loaded = 0, detail = 0;
  for (const { plate, photoMesh } of segments.values()) {
    if (!plate) continue;
    requested++;
    const map = photoMesh.material.map;
    if (!map.userData.width) continue;
    loaded++;
    if (!inspected || inspected === photoMesh) {
      detail = Math.max(detail, map.image.width, map.image.height);
    }
  }
  return { requested, loaded, detail };
}

function pause(ms, signal) {
  return new Promise((resolve, reject) => {
    const stop = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', stop); resolve(); }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });
}

// A dropped connection or busy server may recover, so keep trying while the
// plate still wants its photo. Missing and undecodable files fail for good.
async function withRetry(src, signal, load) {
  for (let delay = 1000; ; delay = Math.min(delay * 2, MAX_RETRY_DELAY)) {
    try {
      return await load();
    } catch (error) {
      if (signal.aborted || !error.retryable) throw error;
      if (delay === 1000) console.warn('Retrying', src, error);
      await pause(delay, signal);
    }
  }
}

async function download(src, signal) {
  let status;
  try {
    const response = await fetch(src, { signal });
    status = response.status;
    if (!response.ok) throw new Error(`Photo request failed: ${status}`);
    return await response.blob();
  } catch (error) {
    // Without an error status, the connection failed before or during the body.
    const retryable = !(status >= 400 && status < 500) || status === 408 || status === 429;
    throw Object.assign(new Error(error.message, { cause: error }), { retryable });
  }
}

export function photoCache(capabilities) {
  const previewSize = Math.min(1536, capabilities.maxTextureSize);
  const detailSize = Math.min(4096, capabilities.maxTextureSize);
  const anisotropy = Math.min(16, capabilities.getMaxAnisotropy());
  const previews = new Map();
  const queue = [];
  let active = 0;

  async function decode(src, size, signal) {
    const blob = await download(src, signal);
    signal.throwIfAborted();
    let bitmap = await createImageBitmap(blob, { imageOrientation: 'flipY' });
    const { width, height } = bitmap;
    try {
      signal.throwIfAborted();
      const scale = size / Math.max(width, height);
      if (scale < 1) {
        const small = await createImageBitmap(bitmap, {
          resizeWidth: Math.max(1, Math.round(width * scale)),
          resizeHeight: Math.max(1, Math.round(height * scale)),
          resizeQuality: 'high',
        });
        bitmap.close();
        bitmap = small;
        signal.throwIfAborted();
      }
      const texture = new THREE.Texture(bitmap);
      texture.flipY = false;
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = anisotropy;
      texture.needsUpdate = true;
      texture.userData = { width, height };
      texture.addEventListener('dispose', () => bitmap.close());
      return texture;
    } catch (error) {
      bitmap.close();
      throw error;
    }
  }

  function pump() {
    while (active < 3 && queue.length) {
      const { src, signal, resolve, reject } = queue.shift();
      if (signal.aborted) { resolve(null); continue; }
      active++;
      decode(src, previewSize, signal).then(resolve, reject).finally(() => { active--; pump(); });
    }
  }

  function loadPreview(src, signal) {
    return new Promise((resolve, reject) => {
      queue.push({ src, signal, resolve, reject });
      pump();
    });
  }

  return function hangPhoto(src, display, unavailable) {
    let entry = previews.get(src);
    if (!entry) {
      const controller = new AbortController();
      const { signal } = controller;
      const ready = withRetry(src, signal, () => loadPreview(src, signal)).catch(error => {
        if (!signal.aborted) console.warn('Could not load', src, error);
        return null;
      });
      entry = { refs: 0, ready, controller };
      previews.set(src, entry);
    }
    entry.refs++;

    let preview, detail, request;
    let focused = false, disposed = false;

    function upgrade() {
      const { width, height } = preview.userData;
      if (Math.max(width, height) <= previewSize || detailSize <= previewSize) return;
      request = new AbortController();
      const { signal } = request;
      withRetry(src, signal, () => decode(src, detailSize, signal)).then(texture => {
        if (signal.aborted) return texture.dispose();
        detail = texture;
        display(detail);
      }).catch(error => {
        if (!signal.aborted) console.warn('Keeping preview of', src, error);
      });
    }

    function releaseDetail() {
      request?.abort();
      detail?.dispose();
      request = detail = null;
    }

    const ready = entry.ready.then(texture => {
      if (disposed) return;
      if (!texture) return unavailable?.();
      preview = texture;
      display(preview);
      if (focused) upgrade();
    });

    return {
      ready,
      focus(value) {
        if (focused === value) return;
        focused = value;
        if (!preview) return;
        if (focused) upgrade();
        else {
          if (detail) display(preview);
          releaseDetail();
        }
      },
      dispose() {
        disposed = true;
        releaseDetail();
        if (--entry.refs === 0) {
          previews.delete(src);
          entry.controller.abort();
          entry.ready.then(texture => texture?.dispose(), () => {});
        }
      },
    };
  };
}

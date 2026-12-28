// All occurrences of a photograph share a walking texture. Only the nearest
// plate or the one being inspected needs a second, full-detail bitmap.
import * as THREE from 'three';

export function photoCache(capabilities) {
  const previewSize = Math.min(1536, capabilities.maxTextureSize);
  const detailSize = Math.min(4096, capabilities.maxTextureSize);
  const anisotropy = Math.min(16, capabilities.getMaxAnisotropy());
  const previews = new Map();
  const queue = [];
  let active = 0;

  async function decode(src, size, signal) {
    const response = await fetch(src, { signal });
    if (!response.ok) throw new Error(`Photo request failed: ${response.status}`);
    const blob = await response.blob();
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

  return function hangPhoto(src, display) {
    let entry = previews.get(src);
    if (!entry) {
      const controller = new AbortController();
      const ready = new Promise((resolve, reject) => {
        queue.push({ src, signal: controller.signal, resolve, reject });
        pump();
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
      decode(src, detailSize, signal).then(texture => {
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
      preview = texture;
      display(preview);
      if (focused) upgrade();
    }).catch(error => {
      if (!disposed) console.warn('Could not load', src, error);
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

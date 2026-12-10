// Surface-owned local package loading. Importing this module does not fetch.
import { openEcosystemPackage } from './ecosystem-package.js';

const ROOT = new URL('../../assets/ecosystems/', import.meta.url);
const MAX_MANIFEST = 64 * 1024;
const MAX_GEOMETRY = 96 * 1024 * 1024;
const MAX_CATALOG = 2 * 1024 * 1024;

async function readBytes(url, limit, fetcher, signal, exact = false) {
  const response = await fetcher(url, {signal});
  if (!response.ok || !response.body) throw Error('ECO1 local file unavailable: ' + url.pathname);
  const reader = response.body.getReader();
  const bytes = new Uint8Array(limit);
  let offset = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      if (offset + value.length > limit) throw Error('ECO1 local file too large: ' + url.pathname);
      bytes.set(value, offset);
      offset += value.length;
    }
    if (exact && offset !== limit) throw Error('ECO1 local file truncated: ' + url.pathname);
    return bytes.subarray(0, offset);
  } finally {
    await reader.cancel();
    reader.releaseLock();
  }
}

// Call once on game activation, not application startup or every frame.
// The caller owns the returned immutable atlas and its lifetime.
export async function loadLocalEcosystemAtlas({root = ROOT, fetcher = globalThis.fetch,
  signal, subtle = globalThis.crypto?.subtle} = {}) {
  if (!subtle) throw Error('ECO1 integrity verification requires a secure context');
  const manifestBytes = await readBytes(new URL('manifest.json', root), MAX_MANIFEST, fetcher, signal);
  const manifest = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(manifestBytes));
  const size = (n, max) => Number.isSafeInteger(n) && n > 0 && n <= max;
  if (manifest?.format !== 'ECO1' || manifest.status !== 'validated' ||
      !size(manifest.geometry_bytes, MAX_GEOMETRY) || !size(manifest.dictionary_bytes, MAX_CATALOG)) {
    throw Error('ECO1 invalid local manifest');
  }
  const geometry = await readBytes(new URL('ecosystems.bin', root), manifest.geometry_bytes, fetcher, signal, true);
  const dictionary = await readBytes(new URL('catalog.json', root), manifest.dictionary_bytes, fetcher, signal, true);
  return openEcosystemPackage(manifest, geometry, dictionary, subtle);
}

import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, realpath, readFile, writeFile } from 'node:fs/promises';
import { resolve, dirname, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

export function normalizeInventory(paths) {
  if (!Array.isArray(paths) || !paths.includes('index.html')) throw new Error('Required index.html missing');
  const seen = new Set();
  for (const path of paths) {
    if (typeof path !== 'string' || !path.split('/').every(segment => /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(segment) && !segment.endsWith('.'))) throw new Error('Unsafe path: ' + path);
    const key = path.toLowerCase();
    if (seen.has(key)) throw new Error('Duplicate path: ' + path);
    seen.add(key);
  }
  return [...paths].sort();
}

export async function generateManifest(root, paths, sourceCommit) {
  if (typeof sourceCommit !== 'string' || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(sourceCommit)) throw new Error('Expected full Git commit SHA (40 or 64 lowercase hex characters)');
  const base = await realpath(root);
  const files = [];
  for (const path of normalizeInventory(paths)) {
    const full = resolve(base, path);
    if (!(full.startsWith(base + sep))) throw new Error('Path escapes root');
    let current = base;
    for (const segment of path.split('/')) {
      current = resolve(current, segment);
      if ((await lstat(current)).isSymbolicLink()) throw new Error('Symlink: ' + path);
    }
    if (!(await lstat(full)).isFile()) throw new Error('Not a regular file: ' + path);
    const hash = createHash('sha256');
    let bytes = 0;
    for await (const chunk of createReadStream(full, { highWaterMark: 65536 })) {
      bytes += chunk.length;
      if (!Number.isSafeInteger(bytes)) throw new Error('File too large');
      hash.update(chunk);
    }
    files.push({path, bytes, sha256: hash.digest('hex')});
  }
  const buildHash = createHash('sha256').update(JSON.stringify(files), 'utf8').digest('hex');
  // Legacy v1 alias remains until the storage/worker migration (#36).
  return {schemaVersion: 1, buildHash, releaseId: buildHash, sourceCommit, entryPath: 'index.html', files};
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [root, inventory, commit, output] = process.argv.slice(2);
  if (!root || !inventory || !commit || !output) throw new Error('Usage: node tools/release-manifest.mjs ROOT INVENTORY_JSON COMMIT OUTPUT');
  const paths = JSON.parse(await readFile(inventory, 'utf8'));
  const manifest = await generateManifest(root, paths, commit);
  // Output is a staging artifact, never the live publication pointer.
  await writeFile(output, JSON.stringify(manifest, null, 2) + '\n', {flag: 'wx'});
}

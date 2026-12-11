import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateManifest, normalizeInventory } from '../tools/release-manifest.mjs';

const root = await mkdtemp(join(tmpdir(), 'deadworld-release-'));
const commit = 'a'.repeat(40);
try {
  await mkdir(join(root, 'src'));
  await writeFile(join(root, 'index.html'), 'game');
  await writeFile(join(root, 'src/main.js'), 'start');
  const paths = ['src/main.js', 'index.html'];
  const first = await generateManifest(root, paths, commit);
  assert.deepEqual(first, await generateManifest(root, [...paths].reverse(), commit));
  const expected = [{path:'index.html',bytes:4,sha256:createHash('sha256').update('game').digest('hex')},{path:'src/main.js',bytes:5,sha256:createHash('sha256').update('start').digest('hex')}];
  assert.deepEqual(first.files, expected);
  assert.equal(first.buildHash,first.releaseId);
  assert.equal(first.releaseId, createHash('sha256').update(JSON.stringify(expected)).digest('hex'));
  assert.equal((await generateManifest(root, paths, 'b'.repeat(40))).releaseId, first.releaseId);
  const sha256Commit = 'c'.repeat(64);
  const alternate = await generateManifest(root, paths, sha256Commit);
  assert.equal(alternate.sourceCommit, sha256Commit);
  assert.equal(alternate.releaseId, first.releaseId);
  for (const invalidCommit of ['a'.repeat(39), 'a'.repeat(41), 'a'.repeat(63), 'a'.repeat(65), 'G'.repeat(64), 123]) {
    await assert.rejects(generateManifest(root, paths, invalidCommit), /Expected full Git commit SHA/);
  }
  await writeFile(join(root, 'src/main.js'), 'changed');
  assert.notEqual((await generateManifest(root, paths, commit)).releaseId, first.releaseId);
  for (const invalid of ['../bad','src/../bad','/bad','src//bad','a%2fb','a\\b','INDEX.HTML','src/a.','index.html']) {
    assert.throws(() => normalizeInventory(['index.html', invalid]));
  }
  assert.throws(() => normalizeInventory(['src/main.js']));
  await assert.rejects(generateManifest(root, ['index.html','missing.js'], commit));
  await assert.rejects(generateManifest(root, ['index.html','src'], commit));
  await assert.rejects(generateManifest(root, paths, 'main'));
  await symlink(join(root, 'src'), join(root, 'alias'), 'dir');
  await assert.rejects(generateManifest(root, ['index.html','alias/main.js'], commit), /Symlink/);
  console.log('Release manifest fixtures passed');
} finally {
  await rm(root, {recursive:true,force:true});
}

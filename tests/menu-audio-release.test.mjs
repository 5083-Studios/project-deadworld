import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { releaseInventory, launcherFiles } from '../tools/build-release.mjs';
import { generateManifest } from '../tools/release-manifest.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const soundtrack = 'assets/audio/menu-theme.mp3';
const license = 'assets/audio/LICENSE.md';
const tracked = execFileSync('git', ['ls-files', '-z'], {cwd:root, encoding:'utf8'}).split('\0').filter(Boolean);
const inventory = releaseInventory(tracked);
for (const path of [soundtrack, license]) {
  assert.equal(inventory.filter(p => p === path).length, 1);
  assert.ok(!launcherFiles.includes(path));
  assert.throws(() => releaseInventory(tracked.filter(p => p !== path)), /Missing tracked release dependency/);
}
const stage = await mkdtemp(join(tmpdir(), 'deadworld-menu-release-'));
try {
  await mkdir(join(stage, 'assets/audio'), {recursive:true});
  await writeFile(join(stage, 'index.html'), 'fixture');
  const paths = ['index.html', soundtrack, license];
  const audio = await readFile(join(root, soundtrack));
  const notice = await readFile(join(root, license));
  await writeFile(join(stage, soundtrack), audio);
  await writeFile(join(stage, license), notice);
  const commit = 'a'.repeat(40);
  const first = await generateManifest(stage, paths, commit);
  assert.deepEqual(first.files.find(file => file.path === soundtrack), {
    path:soundtrack, bytes:audio.length, sha256:createHash('sha256').update(audio).digest('hex')
  });
  assert.ok(first.files.some(file => file.path === license));
  await writeFile(join(stage, soundtrack), Buffer.concat([audio, Buffer.from([0])]));
  assert.notEqual((await generateManifest(stage, paths, commit)).releaseId, first.releaseId);
  console.log('Menu audio release inventory and version fixtures passed');
} finally {
  await rm(stage, {recursive:true,force:true});
}

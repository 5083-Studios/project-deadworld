import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { allocateBuildId, registerBuild } from '../tools/build-identity.mjs';

const a='a'.repeat(64),b='b'.repeat(64),c='c'.repeat(64);
const today=new Date('2026-12-10T23:59:59Z'),tomorrow=new Date('2026-12-11T00:00:00Z');
const empty={schemaVersion:1,builds:[]};
const first=allocateBuildId(empty,a,today);
assert.equal(first.buildId,'0.2026.12.10.0001');
assert.equal(empty.builds.length,0);
const second=allocateBuildId(first.registry,b,today);
assert.equal(second.buildId,'0.2026.12.10.0002');
assert.equal(allocateBuildId(second.registry,a,tomorrow).buildId,first.buildId);
assert.equal(allocateBuildId(second.registry,c,tomorrow).buildId,'0.2026.12.11.0001');
assert.throws(()=>allocateBuildId({schemaVersion:1,builds:[...second.registry.builds,{buildHash:c,buildId:first.buildId}]},c,today),/Conflicting/);
assert.throws(()=>allocateBuildId({schemaVersion:1,builds:[{buildHash:a,buildId:'0.2026.02.30.0001'}]},b,today),/date/);
assert.throws(()=>allocateBuildId({schemaVersion:1,builds:[{buildHash:a,buildId:'0.2026.12.10.9999'}]},b,today),/capacity/);
assert.throws(()=>allocateBuildId(empty,'bad',today),/hash/);
const root=await mkdtemp(join(tmpdir(),'dw-build-id-'));
try {
  const path=join(root,'registry.json');
  await assert.rejects(registerBuild(path,a,today),/ENOENT/);
  await writeFile(path,JSON.stringify(empty));
  assert.equal(await registerBuild(path,a,today),first.buildId);
  assert.equal(await registerBuild(path,a,tomorrow),first.buildId);
  assert.equal(await registerBuild(path,b,today),second.buildId);
  assert.deepEqual(JSON.parse(await readFile(path,'utf8')),second.registry);
  await mkdir(path+'.lock');
  await assert.rejects(registerBuild(path,c,today),/locked/);
  assert.deepEqual(JSON.parse(await readFile(path,'utf8')),second.registry);
} finally {await rm(root,{recursive:true,force:true});}
console.log('Build identity fixtures passed');

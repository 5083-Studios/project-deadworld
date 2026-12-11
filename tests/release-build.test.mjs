import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { buildRelease, launcherFiles, releaseInventory } from '../tools/build-release.mjs';

const temp=await mkdtemp(join(tmpdir(),'deadworld-release-test-'));
const root=join(temp,'source'),out=join(temp,'site');
const tileRoot='assets/terrain/global-v2/';
const bytes=Buffer.from('tile');
const digest=createHash('sha256').update(bytes).digest('hex');
async function put(path,data) {
  const full=join(root,path);
  await mkdir(dirname(full),{recursive:true});await writeFile(full,data);
}
function git(...args){return execFileSync('git',args,{cwd:root,stdio:'pipe'});}
try {
  await mkdir(root);git('init','-q','--object-format=sha256');git('config','user.email','test@example.invalid');git('config','user.name','Fixture');
  for(const path of [...launcherFiles,'index.html','styles/world.css','src/main.js','src/runtime/release-activation.js','src/runtime/game-release-management.js',
    'assets/catalogs/stars.bin','assets/catalogs/catalog-license.txt','assets/soil/soil-global.bin.gz',
    'assets/soil/soil-global.json','assets/soil/LICENSE.md','assets/textures/soil.jpg',
    'src/world-data/soil-pilot-LICENSE.md','assets/ui/main-menu.svg','assets/audio/menu-theme.mp3','assets/audio/LICENSE.md',
    'assets/vegetation/grass-ecoregions.json']) await put(path,path);
  await put('launcher.html','<!doctype html><html><head></head><body>launcher</body></html>');
  for(let north=-75;north<=90;north+=15)for(let west=-180;west<=165;west+=15)
    await put(tileRoot+'etopo_2022_v1_15s_'+(north<0?'s':'n')+String(Math.abs(north)).padStart(2,'0')+
      (west<0?'w':'e')+String(Math.abs(west)).padStart(3,'0')+'_surface.bin',bytes);
  await put(tileRoot+'index-v1.json',JSON.stringify({layout:'global-block-index-v1',
    payloadBytes:288*bytes.length,tiles:Array.from({length:288},()=>[digest,'fixture'])}));
  await put('assets/ecosystems/ecosystems.bin',bytes);
  await put('assets/ecosystems/catalog.json',bytes);
  await put('assets/ecosystems/manifest.json',JSON.stringify({format:'ECO1',status:'validated',
    geometry_bytes:bytes.length,geometry_sha256:digest,dictionary_bytes:bytes.length,dictionary_sha256:digest}));
  await put('assets/ecosystems/deadworld-ecosystems-candidate.zip','source archive only');
  await put(tileRoot+'batch-manifest.json','staging only');
  await put('tests/ignore.js','not game');git('add','.');git('commit','-qm','fixture');
  const manifest=await buildRelease(root,out);
  assert.match(manifest.sourceCommit,/^[a-f0-9]{64}$/);
  assert.equal(manifest.sourceCommit,git('rev-parse','HEAD').toString().trim());
  const stored=JSON.parse(await readFile(join(out,'release-manifest.json'),'utf8'));
  assert.deepEqual(stored,{...manifest,generation:1});
  for(const path of ['src/runtime/release-activation.js','src/runtime/game-release-management.js','src/persistence/release-storage.js','src/persistence/sha256.js'])assert(manifest.files.some(f=>f.path===path));
  assert.match(await readFile(join(out,'index.html'),'utf8'),/launcher/);
  assert.match(await readFile(join(out,'releases','latest','index.html'),'utf8'),/<base href="\.\.\/\.\.\/">/);
  assert.deepEqual(JSON.parse(await readFile(join(out,'release-manifests',manifest.releaseId+'.json'),'utf8')),manifest);
  assert.equal(await readFile(join(out,'release-content',manifest.releaseId,'index.html'),'utf8'),'index.html');
  for(const path of ['styles/brand.css','assets/fonts/Anton-Regular.ttf','assets/fonts/Anton-OFL.txt']){
    assert.equal(await readFile(join(out,path),'utf8'),path);
    assert.equal(await readFile(join(out,'release-content',manifest.releaseId,path),'utf8'),path);
    assert(manifest.files.some(f=>f.path===path));
  }
  assert.equal(await readFile(join(out,'release-content',manifest.releaseId,'assets/ui/main-menu.svg'),'utf8'),'assets/ui/main-menu.svg');
  assert(manifest.files.some(f=>f.path==='assets/ui/main-menu.svg'));
  for(const path of ['assets/ecosystems/manifest.json','assets/ecosystems/ecosystems.bin',
    'assets/ecosystems/catalog.json','assets/vegetation/grass-ecoregions.json']){
    assert(manifest.files.some(f=>f.path===path));
    assert.deepEqual(await readFile(join(out,'release-content',manifest.releaseId,path)),await readFile(join(root,path)));
    assert.throws(()=>releaseInventory(git('ls-files').toString().trim().split('\n').filter(p=>p!==path)),/Missing tracked/);
  }
  assert(!manifest.files.some(f=>f.path.endsWith('.zip')));
  assert.equal(manifest.files.filter(f=>f.path.endsWith('_surface.bin')).length,288);
  assert(!manifest.files.some(f=>f.path.includes('batch-manifest')||f.path.startsWith('tests/')||
    f.path==='release-storage-worker.js'||f.path==='src/runtime/release-entry.js'));
  const second=await buildRelease(root,join(temp,'repeat'));
  assert.equal(second.releaseId,manifest.releaseId);
  await assert.rejects(buildRelease(root,out),/already exists/);
  assert.throws(()=>releaseInventory(['index.html']),/Missing tracked/);
  await put('src/main.js','changed');await assert.rejects(buildRelease(root,join(temp,'dirty')),/clean/);
  git('add','.');git('commit','-qm','change');
  const nextDir=join(temp,'next');
  const next=await buildRelease(root,nextDir,{retainFrom:out});
  assert.notEqual(next.releaseId,manifest.releaseId);
  assert.equal(JSON.parse(await readFile(join(nextDir,'release-manifest.json'),'utf8')).generation,2);
  await assert.rejects(buildRelease(root,join(temp,'stale'),{retainFrom:nextDir,generation:2}),/must advance/);
  await assert.rejects(buildRelease(root,join(temp,'invalid-gen'),{generation:0}),/positive safe-integer/);
  assert.deepEqual(JSON.parse(await readFile(join(nextDir,'release-manifests',manifest.releaseId+'.json'),'utf8')),manifest);
  assert.equal(await readFile(join(nextDir,'release-content',manifest.releaseId,'src/main.js'),'utf8'),'src/main.js');
  assert.equal(await readFile(join(nextDir,'release-content',next.releaseId,'src/main.js'),'utf8'),'changed');
  assert.match(await readFile(join(nextDir,'releases',manifest.releaseId,'index.html'),'utf8'),/launcher/);
  const repeatDir=join(temp,'republished');
  assert.equal((await buildRelease(root,repeatDir,{retainFrom:nextDir})).releaseId,next.releaseId);
  assert.equal(JSON.parse(await readFile(join(repeatDir,'release-manifest.json'),'utf8')).generation,3);
  await put('src/main.js','src/main.js');git('add','.');git('commit','-qm','rollback');
  const rollbackDir=join(temp,'rollback');
  assert.equal((await buildRelease(root,rollbackDir,{retainFrom:repeatDir})).releaseId,manifest.releaseId);
  assert.equal(JSON.parse(await readFile(join(rollbackDir,'release-manifest.json'),'utf8')).generation,4);
  await put('assets/ecosystems/ecosystems.bin','corrupted bytes');
  git('add','.');git('commit','-qm','invalid ecosystem');
  await assert.rejects(buildRelease(root,join(temp,'bad-ecosystem')),/Ecosystem package does not match/);
  console.log('release-build regression passed');
} finally {await rm(temp,{recursive:true,force:true});}

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { buildRelease, publishLocalRelease, launcherFiles, releaseInventory } from '../tools/build-release.mjs';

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
    'src/world-data/soil-pilot-LICENSE.md','assets/ui/main-menu.svg','assets/audio/menu-theme.mp3','assets/audio/LICENSE.md']) await put(path,path);
  await put('launcher.html','<html><head></head><body>launcher</body></html>');
  for(let north=-75;north<=90;north+=15)for(let west=-180;west<=165;west+=15)
    await put(tileRoot+'etopo_2022_v1_15s_'+(north<0?'s':'n')+String(Math.abs(north)).padStart(2,'0')+
      (west<0?'w':'e')+String(Math.abs(west)).padStart(3,'0')+'_surface.bin',bytes);
  await put(tileRoot+'index-v1.json',JSON.stringify({layout:'global-block-index-v1',
    payloadBytes:288*bytes.length,tiles:Array.from({length:288},()=>[digest,'fixture'])}));
  await put(tileRoot+'batch-manifest.json','staging only');
  await put('tests/ignore.js','not game');git('add','.');git('commit','-qm','fixture');
  const manifest=await buildRelease(root,out);
  assert.match(manifest.sourceCommit,/^[a-f0-9]{64}$/);
  assert.equal(manifest.sourceCommit,git('rev-parse','HEAD').toString().trim());
  const stored=JSON.parse(await readFile(join(out,'release-manifest.json'),'utf8'));
  assert.deepEqual(stored,{...manifest,generation:1});
  assert.deepEqual(JSON.parse(await readFile(join(out,'releases',manifest.releaseId,'release-manifest.json'),'utf8')),manifest);
  assert(!manifest.files.some(f=>f.path==='release-manifest.json'));
  for(const path of ['src/runtime/release-activation.js','src/runtime/game-release-management.js',
    'src/persistence/release-storage.js','src/persistence/sha256.js'])assert(manifest.files.some(f=>f.path===path));
  assert.match(await readFile(join(out,'latest','index.html'),'utf8'),/<base href="\.\.\/">/);
  assert.match(await readFile(join(out,'history',manifest.releaseId,'index.html'),'utf8'),/<base href="\.\.\/\.\.\/">/);
  assert.equal(await readFile(join(out,'index.html'),'utf8'),'<html><head></head><body>launcher</body></html>');
  assert.equal(await readFile(join(out,'releases',manifest.releaseId,'index.html'),'utf8'),'index.html');
  for(const path of ['styles/brand.css','assets/fonts/Anton-Regular.ttf','assets/fonts/Anton-OFL.txt']){
    assert.equal(await readFile(join(out,path),'utf8'),path);
    assert.equal(await readFile(join(out,'releases',manifest.releaseId,path),'utf8'),path);
    assert(manifest.files.some(f=>f.path===path));
  }
  assert.equal(await readFile(join(out,'releases',manifest.releaseId,'assets/ui/main-menu.svg'),'utf8'),'assets/ui/main-menu.svg');
  assert(manifest.files.some(f=>f.path==='assets/ui/main-menu.svg'));
  assert.equal(manifest.files.filter(f=>f.path.endsWith('_surface.bin')).length,288);
  assert(!manifest.files.some(f=>f.path.includes('batch-manifest')||f.path.startsWith('tests/')||
    f.path==='release-storage-worker.js'||f.path==='src/runtime/release-entry.js'));
  const second=await buildRelease(root,join(temp,'repeat'));
  assert.equal(second.releaseId,manifest.releaseId);
  await assert.rejects(buildRelease(root,out),/already exists/);
  assert.throws(()=>releaseInventory(['index.html']),/Missing tracked/);
  await put('src/main.js','changed');await assert.rejects(buildRelease(root,join(temp,'dirty')),/clean/);
  git('add','.');git('commit','-qm','change');
  assert.notEqual((await buildRelease(root,join(temp,'next'))).releaseId,manifest.releaseId);
  const published=await publishLocalRelease(root,out);
  assert.notEqual(published.releaseId,manifest.releaseId);
  assert.equal(JSON.parse(await readFile(join(out,'release-manifest.json'),'utf8')).generation,2);
  assert.equal(await readFile(join(out,'releases',manifest.releaseId,'index.html'),'utf8'),'index.html');
  assert.match(await readFile(join(out,'history',manifest.releaseId,'index.html'),'utf8'),/<base href=/);
  await publishLocalRelease(root,out);
  assert.equal(JSON.parse(await readFile(join(out,'release-manifest.json'),'utf8')).generation,3);
  await put('src/main.js','src/main.js');git('add','.');git('commit','-qm','rollback');
  const rollback=await publishLocalRelease(root,out);
  assert.equal(rollback.releaseId,manifest.releaseId);
  assert.equal(JSON.parse(await readFile(join(out,'release-manifest.json'),'utf8')).generation,4);
  console.log('release-build regression passed');
} finally {await rm(temp,{recursive:true,force:true});}

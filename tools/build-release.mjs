import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rename, rm, writeFile, lstat, readFile, readdir, copyFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { generateManifest } from './release-manifest.mjs';

const sharedBrandAssets=['styles/brand.css','assets/fonts/Anton-Regular.ttf','assets/fonts/Anton-OFL.txt'];
export const launcherFiles=[
  ...sharedBrandAssets,
  'launcher.html','release-storage-worker.js','styles/release-loading.css',
  'src/runtime/release-entry.js','src/runtime/release-launcher.js',
  'src/persistence/release-storage.js','src/persistence/sha256.js',
  'src/ui/branding.js','src/ui/release-loading.js'
];
const requiredAssets=[
  'assets/catalogs/stars.bin','assets/catalogs/catalog-license.txt',
  'assets/soil/soil-global.bin.gz','assets/soil/soil-global.json','assets/soil/LICENSE.md',
  'assets/textures/soil.jpg','assets/terrain/global-v2/index-v1.json',
  'src/world-data/soil-pilot-LICENSE.md','assets/ui/main-menu.svg',
  'assets/audio/menu-theme.mp3','assets/audio/LICENSE.md',
  'assets/ecosystems/manifest.json','assets/ecosystems/ecosystems.bin','assets/ecosystems/catalog.json',
  'assets/vegetation/grass-ecoregions.json'
];
const tilePrefix='assets/terrain/global-v2/';

// Current full-world prototype closure: game modules, game stylesheet, active
// catalog/soil/terrain and attribution. No tests, old pilots, source archives,
// terrain staging manifests or mutable launcher/worker implementation in the release.
export function releaseInventory(tracked) {
  const names=new Set(tracked);
  // Game-menu management uses the same public persistence adapter. Include
  // its immutable copy and SHA dependency without adding mutable shell code.
  const gameShared=new Set(['src/ui/branding.js','src/persistence/release-storage.js','src/persistence/sha256.js']);
  const shellOnly=new Set(launcherFiles.filter(p=>!gameShared.has(p)));
  const modules=tracked.filter(p=>p.startsWith('src/')&&p.endsWith('.js')&&!shellOnly.has(p));
  const tiles=[];
  for(let id=0;id<288;id++){
    const north=Math.floor(id/24)*15-75,west=id%24*15-180;
    tiles.push(tilePrefix+'etopo_2022_v1_15s_'+(north<0?'s':'n')+
      String(Math.abs(north)).padStart(2,'0')+(west<0?'w':'e')+
      String(Math.abs(west)).padStart(3,'0')+'_surface.bin');
  }
  const game=['index.html','styles/world.css',...sharedBrandAssets,...modules,...requiredAssets,...tiles];
  for(const path of [...game,...launcherFiles,'src/main.js','src/ui/branding.js','src/runtime/game-release-management.js','src/runtime/release-activation.js'])
    if(!names.has(path)) throw Error('Missing tracked release dependency: '+path);
  return [...new Set(game)].sort();
}

function git(root,args,options={}) {
  return execFileSync('git',args,{cwd:root,...options});
}
function clean(root) {
  if(git(root,['status','--porcelain','--untracked-files=no'],{encoding:'utf8'}).trim())
    throw Error('Build from a clean committed checkout');
}
function checkout(root,target,paths) {
  // Only selected tracked bytes, with NUL-delimited paths (also works on Windows).
  git(root,['checkout-index','--prefix='+target.split(sep).join('/')+'/',
    '--stdin','-z'],{input:paths.join('\0')+'\0'});
}

// Retain the previously published, independently verified historical inventory.
async function retainPublished(previous,site) {
  if(!previous)return;
  const dir=join(previous,'release-manifests');
  for(const name of (await readdir(dir)).sort()) {
    if(!/^[a-f0-9]{64}\.json$/.test(name))throw Error('Unexpected historical manifest: '+name);
    const id=name.slice(0,-5);
    const prior=JSON.parse(await readFile(join(dir,name),'utf8'));
    const source=join(previous,'release-content',id);
    const verified=await generateManifest(source,prior.files.map(f=>f.path),prior.sourceCommit);
    if(prior.schemaVersion!==1||prior.releaseId!==id||verified.releaseId!==id||
      prior.entryPath!==verified.entryPath||JSON.stringify(prior.files)!==JSON.stringify(verified.files))
      throw Error('Historical release integrity mismatch: '+id);
    for(const file of verified.files) {
      const target=join(site,'release-content',id,file.path);
      await mkdir(dirname(target),{recursive:true});await copyFile(join(source,file.path),target);
    }
    const copied=await generateManifest(join(site,'release-content',id),verified.files.map(f=>f.path),prior.sourceCommit);
    if(copied.releaseId!==id)throw Error('Historical content changed during staging: '+id);
    await writeFile(join(site,'release-manifests',name),JSON.stringify(prior,null,2)+'\n',{flag:'wx'});
  }
}
function validGeneration(value) {
  if(!Number.isSafeInteger(value)||value<=0)throw Error('Expected positive safe-integer publication generation');
  return value;
}
async function nextGeneration(retainFrom,requested) {
  let prior=0;
  if(retainFrom) {
    const pointer=JSON.parse(await readFile(join(retainFrom,'release-manifest.json'),'utf8'));
    if(pointer.generation===undefined) {
      // First v3 publication from an ADR-009 pre-retention stage. A damaged
      // v3 pointer must not be mistaken for an initial publication.
      const launcher=await readFile(join(retainFrom,'src/runtime/release-launcher.js'),'utf8');
      if(launcher.includes('deadworld-release-probe-v3'))throw Error('Previous v3 publication generation missing');
    } else prior=validGeneration(pointer.generation);
  }
  const generation=validGeneration(requested===undefined?prior+1:requested);
  if(generation<=prior)throw Error('Publication generation must advance');
  return generation;
}
export async function buildRelease(root,output,{retainFrom,generation:requestedGeneration}={}) {
  const generation=await nextGeneration(retainFrom,requestedGeneration);
  root=resolve(root);output=resolve(output);
  clean(root);
  const commit=git(root,['rev-parse','HEAD'],{encoding:'utf8'}).trim();
  const tracked=git(root,['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);
  const inventory=releaseInventory(tracked);
  try {await lstat(output);throw Error('Output already exists; use a new staging directory');}
  catch(error){if(error.code!=='ENOENT')throw error;}
  await mkdir(dirname(output),{recursive:true});
  const work=await mkdtemp(join(dirname(output),'.deadworld-build-'));
  try {
    const game=join(work,'game'),site=join(work,'site');
    await mkdir(game);await mkdir(site);
    checkout(root,game,inventory);
    checkout(root,site,launcherFiles);
    clean(root);
    if(git(root,['rev-parse','HEAD'],{encoding:'utf8'}).trim()!==commit)
      throw Error('Source commit changed during build');
    const manifest=await generateManifest(game,inventory,commit);
    // Guard against accidentally staging terrain pointer files or an incomplete pack.
    const index=JSON.parse(await readFile(join(game,tilePrefix,'index-v1.json'),'utf8'));
    const tileFiles=manifest.files.filter(f=>f.path.startsWith(tilePrefix)&&f.path.endsWith('.bin'));
    if(index.layout!=='global-block-index-v1'||index.tiles?.length!==288||
      tileFiles.reduce((sum,f)=>sum+f.bytes,0)!==index.payloadBytes)
      throw Error('Global terrain package does not match its index');
    const hashes=new Map(tileFiles.map(f=>[f.path,f.sha256]));
    for(let id=0;id<288;id++){
      const north=Math.floor(id/24)*15-75,west=id%24*15-180;
      const path=tilePrefix+'etopo_2022_v1_15s_'+(north<0?'s':'n')+
        String(Math.abs(north)).padStart(2,'0')+(west<0?'w':'e')+
        String(Math.abs(west)).padStart(3,'0')+'_surface.bin';
      if(hashes.get(path)!==index.tiles[id][0]) throw Error('Terrain hash mismatch: '+path);
    }
    // The vegetation loader verifies ECO1 again at Play; reject incomplete release packs here.
    const ecosystem=JSON.parse(await readFile(join(game,'assets/ecosystems/manifest.json'),'utf8'));
    const matches=(path,bytes,sha256)=>manifest.files.some(f=>f.path===path&&f.bytes===bytes&&f.sha256===sha256);
    if(ecosystem.format!=='ECO1'||ecosystem.status!=='validated'||
      !matches('assets/ecosystems/ecosystems.bin',ecosystem.geometry_bytes,ecosystem.geometry_sha256)||
      !matches('assets/ecosystems/catalog.json',ecosystem.dictionary_bytes,ecosystem.dictionary_sha256))
      throw Error('Ecosystem package does not match its manifest');
    await rename(join(site,'launcher.html'),join(site,'index.html'));
    await mkdir(join(site,'release-content'));await mkdir(join(site,'release-manifests'));
    await retainPublished(retainFrom,site);
    const historicalPath=join(site,'release-manifests',manifest.releaseId+'.json');
    let alreadyPublished=false;
    try {await lstat(historicalPath);alreadyPublished=true;}
    catch(error){if(error.code!=='ENOENT')throw error;}
    if(!alreadyPublished) {
      await rename(game,join(site,'release-content',manifest.releaseId));
      await writeFile(historicalPath,JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
    }
    // Public entry shells share the root launcher modules, not game content.
    const shell=await readFile(join(site,'index.html'),'utf8');
    if(!/<head(?:\s[^>]*)?>/i.test(shell)||/<\s*base\b/i.test(shell))
      throw Error('Unexpected launcher head');
    const nested=shell.replace(/<head(?:\s[^>]*)?>/i,head=>head+'<base href="../../">');
    for(const id of ['latest',...(await readdir(join(site,'release-manifests'))).map(name=>name.slice(0,-5))]) {
      const entry=join(site,'releases',id,'index.html');
      await mkdir(dirname(entry),{recursive:true});await writeFile(entry,nested,{flag:'wx'});
    }
    // The pointer is written only after the entire runnable release is staged.
    await writeFile(join(site,'release-manifest.json'),JSON.stringify({...manifest,generation},null,2)+'\n',{flag:'wx'});
    await rename(site,output);
    return manifest;
  } finally {await rm(work,{recursive:true,force:true});}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const [output,...args]=process.argv.slice(2);
  const options={};
  if(!output||args.length%2)throw Error('Usage: node tools/build-release.mjs NEW_OUTPUT_DIRECTORY [--retain-from PREVIOUS_SITE] [--generation N]');
  for(let i=0;i<args.length;i+=2){
    const key=args[i],value=args[i+1];
    if(key==='--retain-from'&&options.retainFrom===undefined)options.retainFrom=value;
    else if(key==='--generation'&&options.generation===undefined)options.generation=Number(value);
    else throw Error('Invalid or repeated build option: '+key);
  }
  const root=fileURLToPath(new URL('../',import.meta.url));
  const manifest=await buildRelease(root,output,options);
  const pointer=JSON.parse(await readFile(join(output,'release-manifest.json'),'utf8'));
  console.log('Checkout '+manifest.sourceCommit+'; staged release '+manifest.releaseId+' generation '+pointer.generation+' ('+manifest.files.length+' verified inventory files)');
}

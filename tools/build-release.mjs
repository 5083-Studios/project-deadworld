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
  'assets/audio/menu-theme.mp3','assets/audio/LICENSE.md'
];
const tilePrefix='assets/terrain/global-v2/';

// Current full-world prototype closure: game modules, game stylesheet, active
// catalog/soil/terrain and attribution. No tests, old pilots, source archives,
// terrain staging manifests or mutable launcher/worker implementation in the release.
export function releaseInventory(tracked) {
  const names=new Set(tracked);
  // Menu release management shares the verified storage adapter and hash helper.
  // Both must be immutable game dependencies as well as launcher dependencies.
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
  for(const path of [...game,...launcherFiles,'src/main.js','src/runtime/release-activation.js','src/runtime/game-release-management.js','src/ui/branding.js'])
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

function publicationGeneration(value) {
  if(!Number.isSafeInteger(value)||value<=0) throw Error('Expected positive safe-integer publication generation');
  return value;
}

async function writeLauncherAlias(site,route,baseHref,html) {
  const folder=join(site,route);
  if(!html.includes('<head>')) throw Error('Launcher shell missing head');
  await mkdir(folder,{recursive:true});
  await writeFile(join(folder,'index.html'),html.replace('<head>','<head>\n  <base href="'+baseHref+'">'));
}

export async function buildRelease(root,output,generation=1) {
  publicationGeneration(generation);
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
    await rename(join(site,'launcher.html'),join(site,'index.html'));
    await mkdir(join(site,'releases'));
    await rename(game,join(site,'releases',manifest.releaseId));
    // The immutable manifest is intentionally outside its own inventory.
    await writeFile(join(site,'releases',manifest.releaseId,'release-manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
    const shell=await readFile(join(site,'index.html'),'utf8');
    await writeLauncherAlias(site,'latest','../',shell);
    await writeLauncherAlias(site,'history/'+manifest.releaseId,'../../',shell);
    // Publication order is independent of inventory identity.
    await writeFile(join(site,'release-manifest.json'),JSON.stringify({...manifest,generation},null,2)+'\n',{flag:'wx'});
    await rename(site,output);
    return manifest;
  } finally {await rm(work,{recursive:true,force:true});}
}

// Local single-origin publisher. Stop the serving process before publishing.
// The lock prevents concurrent publishers; the pointer is replaced last.
export async function publishLocalRelease(root,output) {
  root=resolve(root);output=resolve(output);
  await mkdir(dirname(output),{recursive:true});
  const lock=output+'.publication-lock';
  await mkdir(lock);
  let work;
  try {
    let previous=null;
    try {await lstat(output);}
    catch(error) {if(error.code!=='ENOENT')throw error;return await buildRelease(root,output,1);}
    previous=JSON.parse(await readFile(join(output,'release-manifest.json'),'utf8'));
    const generation=publicationGeneration(publicationGeneration(previous.generation)+1);
    work=await mkdtemp(join(dirname(output),'.deadworld-publish-'));
    const staged=join(work,'site');
    const manifest=await buildRelease(root,staged,generation);
    const archive=join(output,'releases',manifest.releaseId);
    let archiveExists=true;
    try {await lstat(archive);}
    catch(error){if(error.code!=='ENOENT')throw error;archiveExists=false;}
    if(archiveExists) {
      const existing=JSON.parse(await readFile(join(archive,'release-manifest.json'),'utf8'));
      if(existing.releaseId!==manifest.releaseId || JSON.stringify(existing.files)!==JSON.stringify(manifest.files))
        throw Error('Immutable release archive conflict');
      const verified=await generateManifest(archive,manifest.files.map(file=>file.path),existing.sourceCommit);
      if(verified.releaseId!==manifest.releaseId)throw Error('Immutable release archive damaged');
    } else await rename(join(staged,'releases',manifest.releaseId),archive);
    for(const path of launcherFiles.map(p=>p==='launcher.html'?'index.html':p)) {
      const target=join(output,path);
      await mkdir(dirname(target),{recursive:true});
      await copyFile(join(staged,path),target);
    }
    const shell=await readFile(join(staged,'index.html'),'utf8');
    await writeLauncherAlias(output,'latest','../',shell);
    for(const id of await readdir(join(output,'releases'))) {
      if(/^[a-f0-9]{64}$/.test(id)) await writeLauncherAlias(output,'history/'+id,'../../',shell);
    }
    // Atomic same-filesystem pointer replacement after immutable files and shell.
    await rename(join(staged,'release-manifest.json'),join(output,'release-manifest.json'));
    return manifest;
  } finally {
    if(work)await rm(work,{recursive:true,force:true});
    await rm(lock,{recursive:true,force:true});
  }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const [output,option,value]=process.argv.slice(2);
  if(!output||process.argv.length>5||
    (option!==undefined&&option!=='--publish-local'&&option!=='--generation')||
    (option==='--publish-local'&&value!==undefined)||(option==='--generation'&&!value))
    throw Error('Usage: node tools/build-release.mjs OUTPUT [--generation N | --publish-local]');
  const root=fileURLToPath(new URL('../',import.meta.url));
  const manifest=option==='--publish-local'?await publishLocalRelease(root,output):
    await buildRelease(root,output,option==='--generation'?Number(value):1);
  console.log('Staged release '+manifest.releaseId+' ('+manifest.files.length+' verified inventory files)');
}

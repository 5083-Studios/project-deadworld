import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, rmdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const HASH=/^[a-f0-9]{64}$/;
const ID=/^0\.(\d{4})\.(\d{2})\.(\d{2})\.(\d{4})$/;

function dayOf(id) {
  const match=typeof id==='string' && ID.exec(id);
  if(!match || Number(match[4])===0) throw Error('Invalid build ID');
  const day=match.slice(1,4).join('-');
  const date=new Date(day+'T00:00:00Z');
  if(!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10)!==day)
    throw Error('Invalid build ID date');
  return day;
}

// Pure allocation. The caller MUST serialize and persist the returned registry
// using the single project-wide authority before exposing a newly assigned ID.
export function allocateBuildId(registry,buildHash,now=new Date()) {
  if(typeof buildHash!=='string' || !HASH.test(buildHash)) throw Error('Invalid build hash');
  if(registry?.schemaVersion!==1 || !Array.isArray(registry.builds))
    throw Error('Invalid build registry');
  const day=now.toISOString().slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw Error('Invalid build date');
  const hashes=new Map(),ids=new Set();
  let sequence=0;
  for(const entry of registry.builds) {
    if(typeof entry?.buildHash!=='string' || !HASH.test(entry.buildHash) ||
      hashes.has(entry.buildHash) || ids.has(entry.buildId))
      throw Error('Conflicting build registry');
    const registeredDay=dayOf(entry.buildId);
    hashes.set(entry.buildHash,entry.buildId);ids.add(entry.buildId);
    if(registeredDay===day) sequence=Math.max(sequence,Number(entry.buildId.slice(-4)));
  }
  if(hashes.has(buildHash)) return {buildId:hashes.get(buildHash),registry,changed:false};
  if(sequence>=9999) throw Error('Daily build ID capacity exhausted');
  const buildId='0.'+day.replaceAll('-','.')+'.'+String(sequence+1).padStart(4,'0');
  return {buildId,changed:true,registry:{schemaVersion:1,builds:[...registry.builds,{buildHash,buildId}]}};
}

// Optional file-backed authority for explicitly configured shared storage.
// Do not initialize a missing registry automatically: that could fork identity.
// The filesystem must support exclusive mkdir and atomic same-directory rename.
export async function registerBuild(registryPath,buildHash,now=new Date()) {
  const path=resolve(registryPath),lock=path+'.lock',temp=path+'.'+randomUUID()+'.tmp';
  try {await mkdir(lock);}
  catch(error) {
    if(error.code==='EEXIST') throw Error('Build registry locked; retry after the other writer finishes');
    throw error;
  }
  try {
    const current=JSON.parse(await readFile(path,'utf8'));
    const result=allocateBuildId(current,buildHash,now);
    if(result.changed) {
      await writeFile(temp,JSON.stringify(result.registry,null,2)+'\n',{flag:'wx'});
      await rename(temp,path);
    }
    return result.buildId;
  } finally {
    try {await rm(temp,{force:true});}
    finally {await rmdir(lock);}
  }
}

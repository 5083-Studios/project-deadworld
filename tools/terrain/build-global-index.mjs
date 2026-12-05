import {readFile,writeFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {buildGlobalIndex} from './global-index-builder.mjs';
const dir=process.argv[2]??'assets/terrain/global-v2';
const files=(await readdir(dir)).filter(n=>/^batch(?:-\d+)?-manifest\.json$/.test(n));
const index=buildGlobalIndex(await Promise.all(files.map(async n=>JSON.parse(await readFile(join(dir,n),'utf8')))));
await writeFile(join(dir,'index-v1.json'),JSON.stringify(index)+'\n');
console.log(index.tiles.length+' tiles, '+index.payloadBytes+' payload bytes');

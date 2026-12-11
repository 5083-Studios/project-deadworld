import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=read('index.html');
const css=read('styles/world.css');
const startup=read('src/ui/startup-menu.js');
for(const source of [html,css,startup])
  assert.doesNotMatch(source,/startup-ready|continue-menu/i);
assert.match(html,/<section id="startup-menu"[^>]*hidden inert>/);
assert.match(startup,/menuAudio=initializeMenuAudio\(/);
assert.match(startup,/menu\.hidden=false;menu\.inert=false;start\.focus\(\);\s*\}\s*$/);
assert.doesNotMatch(startup,/location\??\./);
console.log('Direct main-menu startup regression passed.');

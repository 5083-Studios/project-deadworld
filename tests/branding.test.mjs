import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const headings=Array.from(html.matchAll(/<h1\b[^>]*\bdata-project-name\b[^>]*>/g),()=>({textContent:''}));
assert.equal(headings.length,2);
assert.ok(html.includes('src="./src/ui/branding.js"'));
assert.ok(!/earthwalk/i.test(html));
globalThis.document={
  title:'',
  querySelectorAll(selector){
    assert.equal(selector,'[data-project-name]');
    return headings;
  }
};
const {PROJECT_NAME,applyProjectName}=await import('../src/ui/branding.js');
assert.equal(PROJECT_NAME,'Project Deadworld');
assert.equal(document.title,PROJECT_NAME+' · Planetary simulator');
assert.deepEqual(headings.map(element=>element.textContent),[PROJECT_NAME,PROJECT_NAME]);
const extra={textContent:''};
headings.push(extra);
applyProjectName(document);
assert.equal(extra.textContent,PROJECT_NAME);
delete globalThis.document;
console.log('Interface branding regression passed.');

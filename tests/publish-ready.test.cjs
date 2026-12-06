// Run: node --test tests/publish-ready.test.cjs
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const source=html.slice(html.indexOf('function ytPrepText('),html.indexOf('let ytPrepGeneration='));
const {ytPrepSuggest,ytPrepEvidence}=new Function('state',source+'\nreturn {ytPrepSuggest,ytPrepEvidence};')({contextData:{transcript:[{start:0,end:4,text:'outside'},{start:5,end:8,text:'Garden tomatoes grow fast.'},{start:14,end:20,text:'outside later'}]}});
test('inline scripts compile',()=>{for(const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))if(m[1].trim())new Function(m[1])});
test('missing context yields no suggestions',()=>assert.equal(ytPrepSuggest(' '),null));
test('three bounded title choices',()=>{const p=ytPrepSuggest('Garden tomatoes grow fast. Harvest ripe tomatoes.');assert.equal(new Set(p.titles).size,3);assert.ok(p.titles.every(t=>t.length<=100))});
test('topic-derived tags and hashtags',()=>{const p=ytPrepSuggest('Garden tomatoes grow fast.');assert.ok(p.tags.includes('tomatoes'));assert.ok(p.description.includes('#tomatoes'))});
test('only overlapping transcript included',()=>assert.equal(ytPrepEvidence({clip:{start:5,end:10,overlays:[]}}),'Garden tomatoes grow fast.'));
test('external file has no inferred story',()=>assert.equal(ytPrepEvidence(null),''));
test('Urdu context retained',()=>assert.ok(ytPrepSuggest('یہ ایک دلچسپ کہانی ہے').titles[0].includes('کہانی')));

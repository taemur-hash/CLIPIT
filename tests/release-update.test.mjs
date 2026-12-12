import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read = p => fs.readFileSync(new URL('../'+p, import.meta.url),'utf8');
const releaseId=JSON.parse(read('release.json')).releaseId;
const next = String(Number(releaseId)+1), later=String(Number(releaseId)+2);
function site(id=releaseId, storage=new Map()) {
  let banner, reloads=0;
  const methods=[], handlers={};
  let remote={schema:1,releaseId:id}, fail=false, guard={busy:false,hasUnsavedWork:false}, confirmation=false;
  const dom = {
    baseURI:'https://example.test/CLIPIT/',querySelector:()=>({content:id}),
    head:{appendChild(){}},body:{appendChild(node){banner=node;}},
    addEventListener(){},createElement:()=>({setAttribute(){},querySelector(selector){
      return selector==='p'?{}:{addEventListener(_,cb){handlers[selector]=cb;}};
    }})
  };
  const nav={onLine:true};
  const win={setInterval(){},addEventListener(){},ClipitUpdateSafety:()=>guard,
    confirm:()=>confirmation,location:{reload(){reloads++;}}};
  vm.runInNewContext(read('update-check.js'),{window:win,document:dom,navigator:nav,URL,
    localStorage:{getItem:key=>storage.get(key),setItem:(k,v)=>storage.set(k,v)},
    fetch:async (url,opts)=>{
      methods.push([url.href,opts.cache]);if(fail) throw Error('offline');
      return {ok:true,json:async()=>remote};
    }});
  return {storage,methods,handlers,win,nav,dom,remote:r=>remote=r,fail:v=>fail=v,guard:g=>guard=g,confirm:v=>confirmation=v,
    get reloads(){return reloads},get banner(){return banner},
    settle:()=>new Promise(setImmediate)};
}
test('same release is silent on launch and repeated checks; only the manifest is fetched',async()=>{
  const s=site();await s.settle();await s.win.ClipitUpdateCheck.checkNow();
  assert.equal(s.banner,undefined);
  assert.deepEqual(s.methods,[['https://example.test/CLIPIT/release.json','no-store'],['https://example.test/CLIPIT/release.json','no-store']]);
});
test('a confirmed newer release is shown; older, malformed and failed reads never start a notice',async()=>{
  const s=site();await s.settle();
  for(const data of [{schema:1,releaseId:'1'}, {schema:1,releaseId:'garbage'}, {schema:2,releaseId:next}]){
    s.remote(data);await s.win.ClipitUpdateCheck.checkNow();assert.equal(s.banner,undefined);
  }
  s.fail(true);await s.win.ClipitUpdateCheck.checkNow();assert.equal(s.banner,undefined);
  s.fail(false);s.remote({schema:1,releaseId:next});await s.win.ClipitUpdateCheck.checkNow();
  assert.equal(s.banner.hidden,false);assert.match(s.banner.innerHTML,/New CLIPIT update available/);
});
test('Later survives relaunch and never suppresses a subsequent release',async()=>{
  const first=site();await first.settle();
  first.remote({schema:1,releaseId:next});await first.win.ClipitUpdateCheck.checkNow();
  first.handlers['#clipit-update-later']();assert.equal(first.banner.hidden,true);
  const reopen=site(releaseId,first.storage);await reopen.settle();
  reopen.remote({schema:1,releaseId:next});await reopen.win.ClipitUpdateCheck.checkNow();assert.equal(reopen.banner,undefined);
  reopen.remote({schema:1,releaseId:later});await reopen.win.ClipitUpdateCheck.checkNow();assert.equal(reopen.banner.hidden,false);
});
test('Refresh guards prevent reload during export or without unsaved-work confirmation',async()=>{
  const s=site();await s.settle();s.remote({schema:1,releaseId:next});await s.win.ClipitUpdateCheck.checkNow();
  s.guard({busy:true,hasUnsavedWork:false});s.handlers['#clipit-update-now']();assert.equal(s.reloads,0);
  s.guard({busy:false,hasUnsavedWork:true});s.handlers['#clipit-update-now']();assert.equal(s.reloads,0);
  s.confirm(true);s.handlers['#clipit-update-now']();assert.equal(s.reloads,1);
});
test('published manifest matches the HTML build and bypasses the service worker cache',()=>{
  assert.match(read('index.html'),new RegExp('name="clipit-release" content="'+releaseId+'"'));
  assert.match(read('sw.js'),/u\.pathname===new URL\('release\.json', self\.registration\.scope\)\.pathname/);
  assert.doesNotMatch(read('sw.js').split('self.addEventListener')[0],/release\.json/);
});

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { once } from 'node:events';
import { chromium, devices } from 'playwright';

const ROOT=process.cwd(), OUT=path.join(ROOT,'tests','artifacts');
fs.mkdirSync(OUT,{recursive:true});
const fixture=path.join(ROOT,'tests','fixtures','stage1-original.mp4');
assert(fs.existsSync(fixture),'Generate the original test fixture first');
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.mp4':'video/mp4'};
const server=http.createServer((req,res)=>{
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 const file=path.resolve(ROOT,'.'+(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(ROOT+path.sep)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){res.writeHead(404);return res.end()}
 res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(file).pipe(res);
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port+'/';
let browser;
try{browser=await chromium.launch({channel:'chrome',headless:true,args:['--autoplay-policy=no-user-gesture-required']})}
catch{browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required']})}
const errors=[];
const owner='UC'+'A'.repeat(22),creator='UC'+'B'.repeat(22),videoId='abcdefghijk';
async function run(mobile){
 const ctx=await browser.newContext({...mobile?devices['Pixel 7']:{viewport:{width:1440,height:900}},acceptDownloads:true});
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
 const prefix=mobile?'pixel7-emulated':'desktop';
 // No OAuth request or upload; mock read-only Creator Watch API responses.
 await ctx.route('https://www.googleapis.com/youtube/v3/**',route=>{
  assert.equal(route.request().method(),'GET');
  const url=new URL(route.request().url());
  const items=url.pathname.endsWith('/channels')?[{id:creator,contentDetails:{relatedPlaylists:{uploads:'UU'+'B'.repeat(22)}}}]
   :url.pathname.endsWith('/playlistItems')?[{contentDetails:{videoId}}]
   :url.pathname.endsWith('/videos')?[{id:videoId,snippet:{channelId:creator,title:'Permitted fixture reference',publishedAt:'2026-12-01T00:00:00Z'},contentDetails:{duration:'PT20M'},statistics:{viewCount:'42'}}]:[];
  return route.fulfill({json:{items}});
 });
 await page.goto(base,{waitUntil:'domcontentloaded'});
 assert.equal(await page.locator('body').getAttribute('data-clipit-screen'),'create');
 assert.equal(await page.locator('#createCutControls').isVisible(),false);
 assert.equal(await page.locator('.results').isVisible(),false);
 await page.screenshot({path:path.join(OUT,prefix+'-01-create.png'),fullPage:true});
 await page.evaluate(({owner,creator})=>{
  localStorage.setItem('clipit_creator_watch_v1_'+owner,JSON.stringify({favorites:[{id:creator,title:'Test creator'}],seen:{}}));
  yt.token='mock-read-only';yt.expiresAt=Date.now()+3600000;yt.channel={id:owner};
  window.dispatchEvent(new Event('clipit:youtube-state'));
 },{owner,creator});
 const nav=mobile?'.mobile-nav':'.desktop-nav';
 await page.locator(nav+' [data-screen="watch"]').click();
 await page.locator('#watchRefresh').click();
 await page.getByRole('button',{name:'Import permitted file'}).waitFor({state:'visible'});
 const chooser=page.waitForEvent('filechooser');
 await page.getByRole('button',{name:'Import permitted file'}).click();
 await (await chooser).setFiles(fixture);
 await page.waitForFunction(()=>document.getElementById('notice').textContent.includes('Video imported successfully'),null,{timeout:20000});
 assert.equal(await page.locator('body').getAttribute('data-clipit-screen'),'create');
 await page.locator('#length').fill('30');await page.locator('#count').selectOption('3');
 await page.locator('#auto').click();
 await page.waitForFunction(()=>document.querySelectorAll('#clipList .clip').length===3&&!document.getElementById('auto').disabled,null,{timeout:70000});
 const cards=page.locator('#clipList .clip');
 assert.equal(await cards.count(),3);
 assert.equal(await page.evaluate(()=>state.clips.every(c=>Math.abs(c.end-c.start-30)<.05)),true);
 await page.waitForFunction(()=>[...document.querySelectorAll('.cut-thumb')].every(i=>i.complete&&i.naturalWidth>0),null,{timeout:30000});
 assert.equal(await page.locator('.results').isVisible(),true);
 await page.screenshot({path:path.join(OUT,prefix+'-02-three-cuts.png'),fullPage:true});
 await cards.nth(0).getByRole('button',{name:'Preview',exact:true}).click();
 await page.waitForFunction(()=>!document.getElementById('cutPreviewPlay').disabled);
 await page.locator('#cutPreviewPlay').click();
 // Accelerated playback for boundary verification; do not change the cut length.
 await page.evaluate(()=>document.getElementById('cutPreviewVideo').playbackRate=4);
 await page.waitForFunction(()=>document.getElementById('cutPreviewStatus').textContent.includes('Cut finished'),null,{timeout:18000});
 const bound=await page.evaluate(()=>({current:document.getElementById('cutPreviewVideo').currentTime,end:state.clips[0].end,sourcePaused:document.getElementById('preview').paused}));
 assert(bound.current<=bound.end+.4,'Preview played past end: '+JSON.stringify(bound));assert(bound.sourcePaused);
 await page.screenshot({path:path.join(OUT,prefix+'-03-bounded-preview.png'),fullPage:true});
 await page.locator('#cutPreviewClose').click();
 await cards.nth(1).getByRole('button',{name:'Edit',exact:true}).click();
 await page.waitForFunction(()=>document.getElementById('editorMessage').textContent.includes('Preview ready'));
 await page.locator('#newText').click();await page.locator('#overlayText').fill('Stage 1 test overlay');
 await page.locator('#editorDone').click();assert.equal(await cards.count(),3);
 await page.locator(nav+' [data-screen="watch"]').click();await page.locator(nav+' [data-screen="create"]').click();
 assert.equal(await cards.count(),3);
 // Interrupted export: store the busy flag then reload; no actual uploaded media.
 await page.evaluate(()=>{state.busy=true;persistDraft()});await page.reload({waitUntil:'domcontentloaded'});
 assert.match(await page.locator('#draftRecovery').innerText(),/Saved draft found/);
 assert.equal(await cards.count(),3);assert.equal(await cards.nth(1).getByRole('button',{name:'Edit',exact:true}).isDisabled(),true);
 await page.locator('#source').setInputFiles(fixture);
 await page.waitForFunction(()=>document.getElementById('notice').textContent.includes('Draft recovered'),null,{timeout:20000});
 assert.equal(await page.evaluate(()=>state.clips[1].overlays[0].text),'Stage 1 test overlay');
 assert.match(await page.locator('#progress').innerText(),/interrupted/);
 await page.screenshot({path:path.join(OUT,prefix+'-04-recovered.png'),fullPage:true});
 await cards.nth(1).getByRole('button',{name:'Render clip',exact:true}).click();
 const rendered=cards.nth(1).locator('.downloaditem');
 await rendered.waitFor({state:'visible',timeout:100000});
 await page.waitForFunction(()=>!state.busy);
 assert.equal(await page.locator('body').getAttribute('data-clipit-screen'),'create');
 assert(await rendered.locator('video').isVisible());
 await page.screenshot({path:path.join(OUT,prefix+'-05-render-review.png'),fullPage:true});
 const saving=page.waitForEvent('download');await rendered.getByRole('button',{name:/Download$/}).click();
 const download=await saving;assert(fs.statSync(await download.path()).size>15000);
 const layout=await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2);assert(layout,'horizontal overflow');
 console.log('PASS '+prefix+': Creator Watch (mock API) → Create → 3 × 30s cuts → bounded preview → edit → tab switch → reload/reselect → render/review/download');
 await ctx.close();
}
try{await run(true);await run(false);assert.equal(errors.length,0,errors.join('; '))}
finally{await browser.close();await new Promise(r=>server.close(r))}

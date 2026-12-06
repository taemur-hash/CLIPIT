import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { once } from 'node:events';
import { chromium, devices } from 'playwright';
const root=process.cwd(), out=path.join(root,'tests','artifacts');
fs.mkdirSync(out,{recursive:true});
const fixture=path.join(root,'tests','fixtures','editor-original.mp4');
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost'), name=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));
 if(!name.startsWith(root+path.sep)||!fs.existsSync(name)||fs.statSync(name).isDirectory()){res.writeHead(404);return res.end()}
 res.writeHead(200,{'Content-Type':mime[path.extname(name)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(name).pipe(res);
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port+'/';
let browser;
try{browser=await chromium.launch({channel:'chrome',headless:true,args:['--autoplay-policy=no-user-gesture-required']})}catch{browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required']})}
const errors=[];
const profiles=[
 ['pixel7',devices['Pixel 7']],
 ['compact',{viewport:{width:360,height:640},isMobile:true,hasTouch:true,deviceScaleFactor:2}],
 ['desktop',{viewport:{width:1440,height:900}}]
];
async function metrics(page){
 return page.evaluate(()=>{
  const r=id=>{const b=document.getElementById(id).getBoundingClientRect();return {top:b.top,bottom:b.bottom,left:b.left,right:b.right,width:b.width,height:b.height}};
  const d=document.getElementById('editorDialog'),s=document.getElementById('editorInspectorScroll');
  return {canvas:r('editorCanvas'),play:r('editorPlay'),seek:r('editorSeek'),done:r('editorClose'),panel:r('editorInspectorScroll'),dialog:r('editorDialog'),scroll:s.scrollTop,scrollHeight:s.scrollHeight,clientHeight:s.clientHeight,dialogScroll:d.scrollTop,viewport:window.visualViewport?.height||innerHeight};
 });
}
function verify(m,label){
 assert(m.canvas.width>70&&m.canvas.height>125,label+' preview too small '+JSON.stringify(m));
 assert(Math.abs(m.canvas.width/m.canvas.height-9/16)<.035,label+' canvas aspect ratio');
 assert(m.canvas.top>=0&&m.canvas.bottom<=m.viewport+1,label+' preview clipped');
 assert(m.seek.bottom<=m.viewport+1&&m.play.top>=0,label+' playback outside viewport');
 assert(m.panel.height>75,label+' no usable tool space '+JSON.stringify(m));
 assert(m.done.top>=0&&m.done.bottom<=m.viewport+1,label+' Done unavailable');
 assert.equal(m.dialogScroll,0,label+' dialog scrolled');
}
async function run(label,opts){
 const ctx=await browser.newContext(opts),page=await ctx.newPage();
 page.on('pageerror',e=>errors.push(label+': '+e.message));
 await page.goto(base,{waitUntil:'domcontentloaded'});
 await page.locator('#source').setInputFiles(fixture);
 await page.waitForFunction(()=>document.getElementById('notice').textContent.includes('Video imported successfully'),null,{timeout:25000});
 await page.locator('#length').fill('3');await page.locator('#count').selectOption('1');await page.locator('#auto').click();
 await page.waitForFunction(()=>document.querySelectorAll('#clipList .clip').length===1&&!document.getElementById('auto').disabled,null,{timeout:45000});
 await page.locator('#clipList .clip').first().getByRole('button',{name:'Edit',exact:true}).click();
 await page.waitForFunction(()=>document.getElementById('editorMessage').textContent.includes('Preview ready'),null,{timeout:25000});
 verify(await metrics(page),label+' add');
 await page.screenshot({path:path.join(out,label+'-01-add.png')});
 await page.locator('#newText').click();
 assert.equal(await page.locator('[data-editor-tab="style"]').getAttribute('aria-pressed'),'true');
 await page.locator('#overlayText').fill('Live text preview');
 await page.locator('#overlaySize').fill('52');
 assert.equal(await page.locator('#sizeValue').innerText(),'52');
 const before=await metrics(page);verify(before,label+' style');
 await page.screenshot({path:path.join(out,label+'-02-style.png')});
 await page.locator('#editorInspectorScroll').evaluate(s=>s.scrollTop=s.scrollHeight);
 const after=await metrics(page);
 assert(Math.abs(before.canvas.top-after.canvas.top)<1&&Math.abs(before.canvas.bottom-after.canvas.bottom)<1,label+' preview moved on tool scroll');
 assert.equal(after.dialogScroll,0);
 if(after.scrollHeight>after.clientHeight+2)assert(after.scroll>0,label+' inspector did not scroll');
 await page.screenshot({path:path.join(out,label+'-03-scrolled.png')});
 await page.locator('[data-editor-tab="timing"]').click();
 assert(await page.locator('#overlayX').isVisible());
 assert.equal(await page.locator('#overlayText').isVisible(),false);
 await page.locator('#overlayX').fill('65');await page.locator('#overlayFrom').fill('0.25');
 verify(await metrics(page),label+' timing');
 await page.screenshot({path:path.join(out,label+'-04-timing.png')});
 await page.locator('[data-editor-tab="add"]').click();await page.locator('#newEmoji').click();
 assert.equal(await page.locator('[data-editor-tab="style"]').getAttribute('aria-pressed'),'true');
 await page.locator('#overlayPicker').selectOption({label:'✍ Live text preview'});
 assert.equal(await page.locator('#overlayText').inputValue(),'Live text preview');
 await page.locator('#editorClose').click();
 assert.equal(await page.locator('#editorDialog').isVisible(),false);
 assert.equal(await page.locator('#clipList .clip').count(),1);
 assert(await page.evaluate(()=>state.clips[0].overlays.some(l=>l.text==='Live text preview'&&l.size===52&&l.x===.65&&l.from===.25)));
 console.log('PASS '+label+': pinned preview, tool-only scrolling, grouped controls, edit persistence and return to clip');
 await ctx.close();
}
try{for(const [label,opts] of profiles)await run(label,opts);assert.equal(errors.length,0,errors.join('; '))}
finally{await browser.close();await new Promise(r=>server.close(r))}

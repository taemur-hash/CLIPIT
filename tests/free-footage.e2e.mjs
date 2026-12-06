import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { once } from 'node:events';
import { chromium, devices } from 'playwright';

const ROOT = process.cwd();
const OUT = path.join(ROOT,'tests','artifacts');
fs.mkdirSync(OUT,{recursive:true});
const fixture = path.join(ROOT,'tests','fixtures','permitted-demo.mp4');
assert(fs.existsSync(fixture),'Test must generate a permitted original MP4 using ffmpeg first');
const mime = {'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.mp4':'video/mp4','.json':'application/json'};
const server = http.createServer((req,res)=>{
 const url = new URL(req.url,'http://localhost');
 let pathname = decodeURIComponent(url.pathname);
 if (pathname === '/') pathname = '/index.html';
 const file = path.resolve(ROOT,'.'+pathname);
 if (!(file===ROOT || file.startsWith(ROOT+path.sep)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
   res.writeHead(404);res.end('Not Found');return;
 }
 res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
 res.setHeader('Cache-Control','no-store');
 res.writeHead(200);fs.createReadStream(file).pipe(res);
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const base = 'http://127.0.0.1:'+server.address().port+'/';
const launchArgs = {headless:true,args:['--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream']};
let browser;
try {
  browser = await chromium.launch({...launchArgs,channel:'chrome'});
  console.log('Browser engine: installed Google Chrome (MP4/H.264 capable)');
} catch (e) {
  console.log('Installed Chrome unavailable; using Playwright Chromium: '+e.message.split('\n')[0]);
  browser = await chromium.launch(launchArgs);
}
const errors=[];
async function checkLayout(page,label){
 const layout=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth}));
 assert(layout.scroll <= layout.client+2,label+' horizontal overflow: '+JSON.stringify(layout));
}
async function runMobile(){
 const ctx=await browser.newContext({...devices['Pixel 7'],acceptDownloads:true});
 const page=await ctx.newPage();
 page.on('pageerror',error=>errors.push('mobile:'+error.message));
 await page.goto(base,{waitUntil:'domcontentloaded'});
 await page.locator('.mobile-nav [data-screen="footage"]').click();
 await page.locator('#freeFootage').waitFor({state:'visible'});
 assert.equal(await page.locator('#freeFootage .footage-tile').count(),4);
 await checkLayout(page,'Android emulation Free Footage');
 await page.screenshot({path:path.join(OUT,'mobile-free-footage.png'),fullPage:true});
 // Link target validated against researched Pexels search URLs. External page is not scraped.
 const href=await page.locator('#freeFootage .footage-tile a').first().getAttribute('href');
 assert.equal(href,'https://www.pexels.com/search/videos/brutalism%20architecture/');
 // Exercise the source-opening action; mock Pexels' response to avoid depending
 // on third-party site availability or performing any download/scrape.
 await ctx.route('https://www.pexels.com/**', route => route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Pexels source navigation test</title>'}));
 const opened = page.waitForEvent('popup');
 await page.locator('#freeFootage .footage-tile a').first().click();
 const pexelsTab = await opened;
 assert.equal(await page.locator('#freeFootage .footage-tile a').first().getAttribute('target'),'_blank','Pexels source should open in a separate tab');
 // Popup event proves opening was triggered; the mocked cross-site navigation may still be about:blank here.
 await pexelsTab.close();
 const videoPage='https://www.pexels.com/video/shadows-on-modern-architectural-wall-40807462/';
 await page.locator('#footageSourceUrl').fill(videoPage);
 await page.locator('#footageSaveSource').click();
 assert.match(await page.locator('#footageSourceStatus').innerText(),/URL ready/);
 const choose=page.waitForEvent('filechooser');
 await page.locator('#footageImportFile').click();
 const picker=await choose;
 await picker.setFiles(fixture);
 await page.waitForTimeout(1200);
 const importDiag=await page.evaluate(()=>({notice:document.getElementById('notice')?.textContent,metadata:document.getElementById('metadata')?.textContent,videoError:document.getElementById('preview')?.error?.code||null,videoDuration:document.getElementById('preview')?.duration||null,fileName:document.getElementById('source')?.files?.[0]?.name||null}));
 console.log('MP4 import diagnostics:',JSON.stringify(importDiag));
 await page.waitForFunction(()=>document.getElementById('notice').textContent.includes('Video imported successfully'),null,{timeout:12000});
 assert.equal(await page.locator('body').getAttribute('data-clipit-screen'),'create');
 const storedSource = await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('clipit:free-footage:v1:')).map(k=>localStorage.getItem(k)));
 assert(storedSource.includes(videoPage),'Pexels source URL did not persist with the imported file');
 await page.locator('#length').fill('3');
 await page.locator('#count').selectOption('1');
 await page.locator('#auto').click();
 await page.waitForFunction(()=>document.querySelectorAll('#clipList .clip').length>0,null,{timeout:45000});
 // On mobile the workspace deliberately keeps generated suggestions in the Clips tab.
 await page.locator('.mobile-nav [data-screen="clips"]').click();
 await page.locator('#clipList .clip').first().waitFor({state:'visible',timeout:45000});
 assert.equal(await page.locator('#clipList .clip').count(),1);
 assert.equal(await page.locator('#clipList .footage-provenance a').first().getAttribute('href'),videoPage);
 await page.screenshot({path:path.join(OUT,'mobile-clip-prepared.png'),fullPage:true});
 await page.locator('#generate').click();
 await page.locator('#downloads .downloaditem').first().waitFor({state:'visible',timeout:120000});
 assert(await page.locator('#downloads .footage-export-source button').first().isVisible(),'Source note action absent');
 const videoPromise=page.waitForEvent('download',{timeout:20000});
 await page.locator('#downloads .downloaditem').first().getByRole('button',{name:/Download$/}).click();
 const downloaded=await videoPromise;
 const videoFile=await downloaded.path();
 assert(fs.statSync(videoFile).size>15000,'Rendered video is unexpectedly small');
 const sourcePromise=page.waitForEvent('download',{timeout:20000});
 await page.locator('#downloads .footage-export-source button').first().click();
 const note=await sourcePromise;
 const noteText=fs.readFileSync(await note.path(),'utf8');
 assert(noteText.includes(videoPage),'Source note missing original Pexels URL');
 assert(noteText.includes('https://www.pexels.com/license/'),'Source note missing license URL');
 await page.screenshot({path:path.join(OUT,'mobile-clip-downloaded.png'),fullPage:true});
 console.log('PASS mobile emulation: Pexels link → source record → Android-style picker → MP4 import → auto-cut → file download + source note');
 await ctx.close();
}
async function runDesktop(){
 const ctx=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true});
 const page=await ctx.newPage();
 page.on('pageerror',error=>errors.push('desktop:'+error.message));
 await page.goto(base,{waitUntil:'domcontentloaded'});
 await page.locator('.desktop-nav [data-screen="footage"]').click();
 await page.locator('#freeFootage').waitFor({state:'visible'});
 assert.equal(await page.locator('#freeFootage .footage-tile').count(),4);
 await checkLayout(page,'Desktop Free Footage');
 await page.screenshot({path:path.join(OUT,'desktop-free-footage.png'),fullPage:true});
 await page.locator('.desktop-nav [data-screen="watch"]').click();
 assert(await page.locator('#creatorWatch').isVisible(),'Creator Watch missing after navigation');
 await page.locator('.desktop-nav [data-screen="youtube"]').click();
 assert(await page.locator('#ytConnect').isVisible(),'YouTube OAuth entry point missing');
 await page.locator('.desktop-nav [data-screen="create"]').click();
 assert(await page.locator('#source').count()===1 && await page.locator('#auto').count()===1,'Existing editing controls changed');
 console.log('PASS desktop layout and Creator Watch / Google sign-in entrypoint smoke tests (no OAuth attempted)');
 await ctx.close();
}
async function runUpdateLifecycle(){
 let release='A';
 const ctx=await browser.newContext({viewport:{width:1000,height:780},acceptDownloads:true});
 const page=await ctx.newPage();
 page.on('pageerror',error=>errors.push('update:'+error.message));
 await page.route('**/*',route=>{
   if(route.request().method()==='HEAD' && route.request().url().startsWith(base)){
     return route.fulfill({status:200,headers:{'etag':'"release-'+release+'"','content-length':'100'}});
   }
   return route.continue();
 });
 await page.goto(base,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>Boolean(window.ClipitUpdateCheck));
 await page.waitForTimeout(700);
 // A is the initial baseline. The visible banner should not be triggered.
 assert.equal(await page.locator('#clipit-update-banner:visible').count(),0);
 release='B';
 await page.evaluate(()=>window.ClipitUpdateCheck.checkNow());
 await page.locator('#clipit-update-banner').waitFor({state:'visible'});
 await page.locator('#clipit-update-later').click();
 assert.equal(await page.locator('#clipit-update-banner:visible').count(),0);
 await page.evaluate(()=>window.ClipitUpdateCheck.checkNow());
 assert.equal(await page.locator('#clipit-update-banner:visible').count(),0,'B reappeared after Later');
 release='C';
 await page.evaluate(()=>window.ClipitUpdateCheck.checkNow());
 await page.locator('#clipit-update-banner').waitFor({state:'visible'});
 assert.equal(await page.locator('#clipit-update-banner:visible').count(),1,'C not shown after dismissing B');
 // Never auto-reload while editing/exporting/uploading. User must choose.
 await page.evaluate(()=>window.ClipitUpdateSafety=()=>({busy:true,hasUnsavedWork:true}));
 await page.locator('#clipit-update-now').click();
 assert.match(await page.locator('#clipit-update-banner p').innerText(),/export or YouTube upload/);
 assert.equal(await page.locator('body').count(),1,'Page navigated despite busy safeguard');
 await page.screenshot({path:path.join(OUT,'update-version-C-notice.png'),fullPage:false});
 console.log('PASS update lifecycle: A baseline → B notice → Later → B dismissed → C notice without reload; busy refresh blocked');
 await ctx.close();
}
try {
 await runDesktop();
 await runUpdateLifecycle();
 await runMobile();
 assert.equal(errors.length,0,'JavaScript errors: '+errors.join(' / '));
 console.log('PASS all browser E2E checks');
} finally {
 await browser.close();
 await new Promise(resolve=>server.close(resolve));
}

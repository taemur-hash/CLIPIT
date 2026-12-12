import { createServer } from 'node:http';
import { readdir, readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createOAuthHandler } from './oauth-core.mjs';

const media = new Map(Object.entries({
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8', '.json':'application/json',
  '.webmanifest':'application/manifest+json', '.svg':'image/svg+xml',
  '.png':'image/png', '.jpg':'image/jpeg', '.webp':'image/webp',
  '.wasm':'application/wasm', '.ico':'image/x-icon'
}));


export function createClipitServer({staticDir,...options}) {
  const api=createOAuthHandler(options);
  return createServer(async (req,res)=>{
    let url;try{url=new URL(req.url,options.origin)}catch{res.writeHead(400);res.end();return}
    const p=url.pathname;
    if(p.startsWith('/api/youtube/'))return api(req,res);
    const name=p==='/'?'index.html':p.slice(1),type=media.get(extname(name));
    if(!staticDir || req.method!=='GET'||!/^[\w.-]+$/.test(name)||!type||name.startsWith('.')){
      res.writeHead(404);res.end();return;
    }
    try {
      const files=await readdir(staticDir,{withFileTypes:true});
      if(!files.some(e=>e.isFile()&&e.name===name))throw Error();
      const file=await readFile(join(staticDir,name));
      res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});res.end(file);
    }catch{res.writeHead(404);res.end();}
  });
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const { Firestore } = await import('@google-cloud/firestore');
  const db=new Firestore();
  const collection=db.collection('clipitYoutubeSessions');
  const store={get:async id=>(await collection.doc(id).get()).data(),
    put:(id,value)=>collection.doc(id).set(value),del:id=>collection.doc(id).delete()};
  createClipitServer({origin:process.env.APP_ORIGIN,clientId:process.env.GOOGLE_CLIENT_ID,
    clientSecret:process.env.GOOGLE_CLIENT_SECRET,key:Buffer.from(process.env.TOKEN_ENCRYPTION_KEY||'','base64'),
    store, staticDir:process.env.CLIPIT_STATIC_DIR||process.cwd()}).listen(process.env.PORT||8080);
}

import { createServer } from 'node:http';
import { randomBytes, createHash, timingSafeEqual, createCipheriv, createDecipheriv } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const SCOPES = ['https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/yt-analytics.readonly'];
const TOKEN = 'https://oauth2.googleapis.com/token';
const REVOKE = 'https://oauth2.googleapis.com/revoke';
const API = '/api/youtube/';
const COOKIE = '__Host-clipit_yt';
const SIX_MONTHS = 180 * 86400;
const hash = value => createHash('sha256').update(value).digest('base64url');
const nonce = () => randomBytes(32).toString('base64url');
const secretId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
const exact = (a, b) => secretId(a) && secretId(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const media = new Map(Object.entries({
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8', '.json':'application/json',
  '.webmanifest':'application/manifest+json', '.svg':'image/svg+xml',
  '.png':'image/png', '.jpg':'image/jpeg', '.webp':'image/webp',
  '.wasm':'application/wasm', '.ico':'image/x-icon'
}));

export function createClipitServer({origin, clientId, clientSecret, key, store, staticDir, fetchImpl=fetch, now=Date.now}) {
  if (new URL(origin).origin !== origin || !origin.startsWith('https://') ||
    !clientId || !clientSecret || !Buffer.isBuffer(key) || key.length !== 32) throw Error('Invalid HTTPS origin or OAuth configuration.');
  const callback = origin + API + 'callback';
  const locks = new Map(); // Deploy this preview as one instance. Do not scale out without distributed locking.
  const seal = (id, value) => {
    const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv);
    c.setAAD(Buffer.from(id)); const encrypted = Buffer.concat([c.update(JSON.stringify(value)), c.final()]);
    return Buffer.concat([iv,c.getAuthTag(),encrypted]).toString('base64url');
  };
  const unseal = (id, value) => {
    const b = Buffer.from(value,'base64url'), d = createDecipheriv('aes-256-gcm',key,b.subarray(0,12));
    d.setAAD(Buffer.from(id)); d.setAuthTag(b.subarray(12,28));
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)),d.final()]));
  };
  const save = (id, entry) => store.put(id, {data:seal(id,entry), expiresAt:new Date(entry.until)});
  const load = async id => {
    const stored=await store.get(id); if (!stored) return null;
    const entry=unseal(id,stored.data);
    if(entry.until<=now()){ await store.del(id); return null; }
    return entry;
  };
  async function lock(id, fn) {
    const previous=locks.get(id)||Promise.resolve();
    const job=previous.catch(()=>{}).then(fn);
    locks.set(id,job);
    try{return await job;}finally{if(locks.get(id)===job)locks.delete(id);}
  }
  const cookie = (id, age) => COOKIE+'='+id+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+age;
  const getId = req => {
    const values=(req.headers.cookie||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(COOKIE+'='));
    const raw=values.length===1?values[0].slice(COOKIE.length+1):null;
    return secretId(raw)?hash(raw):null;
  };
  const remote = async (url, form) => {
    const resp=await fetchImpl(url,{method:'POST',body:new URLSearchParams(form),redirect:'error',signal:AbortSignal.timeout(12000)});
    const body=await resp.json().catch(()=>({}));
    return {ok:resp.ok,body};
  };
  const tokensValid = t => typeof t.access_token==='string' && t.access_token.length>0 && typeof t.expires_in==='number' && t.expires_in>60;
  const json = (res, code, obj) => {
    res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'}); res.end(JSON.stringify(obj));
  };
  const redir = (res, path, setCookie) => {
    const headers={Location:path}; if(setCookie)headers['Set-Cookie']=setCookie;
    res.writeHead(303,headers); res.end();
  };
  return createServer(async (req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Frame-Options','DENY');
    let u; try { u=new URL(req.url,origin); } catch { return json(res,400,{error:'bad_url'}); }
    if(u.origin!==origin)return json(res,400,{error:'bad_url'});
    const p=u.pathname;
    if(!p.startsWith(API)){
      if(!staticDir || req.method!=='GET')return json(res,404,{error:'not_found'});
      let name=p==='/'?'index.html':p.slice(1);
      const type=media.get(extname(name));
      if(!/^[\w.-]+$/.test(name)||!type||name.startsWith('.'))return json(res,404,{error:'not_found'});
      try {
        const files=await readdir(staticDir,{withFileTypes:true});
        if(!files.some(e=>e.isFile()&&e.name===name))throw Error();
        const file=await readFile(join(staticDir,name));
        res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-cache'});res.end(file);
      }catch{return json(res,404,{error:'not_found'});}
      return;
    }
    res.setHeader('Cache-Control','no-store, private');
    res.setHeader('Vary','Cookie');
    // All state changes outside the Google callback require a same-origin POST.
    if(req.method==='POST' && req.headers.origin!==origin) return json(res,403,{error:'origin_denied'});
    const id=getId(req);
    const route=p.slice(API.length);
    try {
      if(route==='status' && req.method==='GET')return json(res,200,{managed:true, connected:Boolean(id && (await load(id))?.refresh)});
      if(route==='start' && req.method==='POST'){
        if(id && (await load(id))?.refresh)return json(res,409,{error:'disconnect_first'});
        const raw=nonce(), sid=hash(raw), state=nonce(), verifier=nonce();
        await save(sid,{state,verifier,until:now()+600000});
        const consent=new URL('https://accounts.google.com/o/oauth2/v2/auth');
        consent.search=new URLSearchParams({client_id:clientId,redirect_uri:callback,response_type:'code',
          scope:SCOPES.join(' '),access_type:'offline',prompt:'consent select_account',state,
          code_challenge:hash(verifier),code_challenge_method:'S256'}).toString();
        res.setHeader('Set-Cookie',cookie(raw,600)); return json(res,200,{url:consent.toString()});
      }
      if(route==='callback' && req.method==='GET'){
        if(!id)return redir(res,'/?yt_connection=failed');
        return await lock(id, async()=>{
          const pending=await load(id);
          if(!pending?.state||!exact(pending.state,u.searchParams.get('state')))return redir(res,'/?yt_connection=failed');
          await store.del(id); // One-use state, including denied or unsuccessful flows.
          const code=u.searchParams.get('code');
          if(u.searchParams.has('error')||!code||code.length>4096)return redir(res,'/?yt_connection=failed',cookie('',0));
          const response=await remote(TOKEN,{code,client_id:clientId,client_secret:clientSecret,
            redirect_uri:callback,grant_type:'authorization_code',code_verifier:pending.verifier});
          const t=response.body;
          if(!response.ok||!tokensValid(t)||typeof t.refresh_token!=='string'||!t.refresh_token||
              !SCOPES.every(scope=>(t.scope||'').split(' ').includes(scope)))
            return redir(res,'/?yt_connection=failed',cookie('',0));
          const raw=nonce();
          await save(hash(raw),{refresh:t.refresh_token,access:t.access_token,expires:now()+t.expires_in*1000,until:now()+SIX_MONTHS*1000});
          return redir(res,'/?yt_connection=connected',cookie(raw,SIX_MONTHS));
        });
      }
      if(route==='token' && req.method==='POST'){
        if(!id)return json(res,401,{error:'connect_required'});
        return await lock(id,async()=>{
          const session=await load(id);
          if(!session?.refresh)return json(res,401,{error:'connect_required'});
          if(session.expires-now()<90000){
            const response=await remote(TOKEN,{client_id:clientId,client_secret:clientSecret,grant_type:'refresh_token',refresh_token:session.refresh});
            const t=response.body;
            if(!response.ok||!tokensValid(t)){
              if(t.error==='invalid_grant'){await store.del(id);res.setHeader('Set-Cookie',cookie('',0));return json(res,401,{error:'connect_required'});}
              return json(res,503,{error:'refresh_unavailable'});
            }
            session.access=t.access_token; session.expires=now()+t.expires_in*1000;
            if(typeof t.refresh_token==='string'&&t.refresh_token)session.refresh=t.refresh_token;
            session.until=now()+SIX_MONTHS*1000; await save(id,session);
          }
          return json(res,200,{access_token:session.access,expires_in:Math.floor((session.expires-now())/1000)});
        });
      }
      if(route==='disconnect' && req.method==='POST'){
        if(!id)return json(res,200,{disconnected:true,google_revoked:false});
        return await lock(id,async()=>{
          const session=await load(id);
          await store.del(id);res.setHeader('Set-Cookie',cookie('',0));
          let revoked=false;
          if(session?.refresh)try{revoked=(await remote(REVOKE,{token:session.refresh})).ok;}catch{}
          return json(res,200,{disconnected:true,google_revoked:revoked});
        });
      }
      return json(res,404,{error:'not_found'});
    }catch{return json(res,503,{error:'connection_unavailable'});}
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

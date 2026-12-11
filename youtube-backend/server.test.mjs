import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createClipitServer } from './server.mjs';
const origin='https://clipit.example';
const scopes=['youtube.upload','youtube.readonly','yt-analytics.readonly'].map(s=>'https://www.googleapis.com/auth/'+s).join(' ');
const body=(v,s=200)=>new Response(JSON.stringify(v),{status:s});
test('authorization, session restore, renewal, disconnect and revocation',async()=>{
 const db=new Map();let current=Date.now(), mode='success', calls=0, revokes=0, verifier;
 const store={get:async k=>db.get(k),put:async(k,v)=>db.set(k,v),del:async k=>db.delete(k)};
 const server=createClipitServer({origin,clientId:'mock',clientSecret:'fake-only',key:Buffer.alloc(32,42),store,now:()=>current,fetchImpl:async(url,opts)=>{
  if(url.endsWith('/revoke')){revokes++;assert.ok(opts.body.get('token').startsWith('refresh_'));return body({})}
  if(opts.body.get('grant_type')==='authorization_code'){
   verifier=opts.body.get('code_verifier');assert.equal(verifier.length,43);
   return body({access_token:'access_first',refresh_token:'refresh_first',expires_in:3600,scope:scopes});
  }
  calls++;
  if(mode==='transient')return body({error:'temporarily_unavailable'},503);
  if(mode==='revoked')return body({error:'invalid_grant'},400);
  return body({access_token:'access_next',refresh_token:'refresh_next',expires_in:3600});
 }});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 try{
  const address='http://127.0.0.1:'+server.address().port;
  const call=(path,{cookie='',method='GET',sender=origin}={})=>fetch(address+'/api/youtube/'+path,{method,redirect:'manual',headers:{origin:sender,cookie}});
  assert.equal((await call('start',{method:'POST',sender:'https://wrong.example'})).status,403);
  const begin=async()=>{
   const start=await call('start',{method:'POST'});assert.equal(start.status,200);
   assert.match(start.headers.get('set-cookie'),/HttpOnly; Secure; SameSite=Lax/);
   const pendingCookie=start.headers.get('set-cookie').split(';')[0];
   const url=new URL((await start.json()).url);
   assert.equal(url.origin,'https://accounts.google.com');
   assert.equal(url.searchParams.get('access_type'),'offline');
   assert.equal(url.searchParams.get('code_challenge_method'),'S256');
   const state=url.searchParams.get('state');
   const callback=(q)=>call('callback?code=synthetic&state='+q,{cookie:pendingCookie});
   assert.equal((await callback('wrong')).headers.get('location'),'/?yt_connection=failed');
   const done=await callback(state);
   assert.equal(done.headers.get('location'),'/?yt_connection=connected');
   assert.equal((await callback(state)).headers.get('location'),'/?yt_connection=failed');
   return done.headers.get('set-cookie').split(';')[0];
  };
  const cookie=await begin();
  assert.equal(db.size,1);assert.doesNotMatch(JSON.stringify([...db]),/access_first|refresh_first|fake-only/);
  const status=await call('status',{cookie});assert.match(status.headers.get('cache-control'),/no-store/);
  assert.deepEqual(await status.json(),{managed:true,connected:true});
  const mint=()=>call('token',{cookie,method:'POST'});
  const currentToken=await mint();assert.equal((await currentToken.json()).access_token,'access_first');
  current+=3601000;
  mode='transient';assert.equal((await mint()).status,503);assert.equal(db.size,1);
  mode='success';const parallel=await Promise.all([mint(),mint()]);
  for(const result of parallel){const j=await result.json();assert.equal(j.access_token,'access_next');assert.equal('refresh_token' in j,false);}
  assert.equal(calls,2);
  const logout=await call('disconnect',{method:'POST',cookie});assert.equal((await logout.json()).google_revoked,true);
  assert.equal(revokes,1);assert.equal(db.size,0);assert.equal((await mint()).status,401);
  const newCookie=await begin();current+=3601000;mode='revoked';
  assert.equal((await call('token',{cookie:newCookie,method:'POST'})).status,401);assert.equal(db.size,0);
 }finally{await new Promise(resolve=>server.close(resolve));}
});

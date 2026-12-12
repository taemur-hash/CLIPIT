import { DurableObject } from 'cloudflare:workers';
import { Buffer } from 'node:buffer';
import { createOAuthHandler } from './oauth-core.mjs';

export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    if(!url.pathname.startsWith('/api/youtube/'))return env.ASSETS.fetch(request);
    if(!env.APP_ORIGIN || url.origin!==env.APP_ORIGIN || !env.GOOGLE_CLIENT_ID ||
      !env.GOOGLE_CLIENT_SECRET || !env.TOKEN_ENCRYPTION_KEY){
      return Response.json({error:'connection_not_configured'}, {status:503,headers:{'Cache-Control':'no-store'}});
    }
    return env.YOUTUBE_SESSIONS.getByName('oauth-v1').fetch(request);
  }
};

export class YouTubeSessions extends DurableObject {
  constructor(ctx,env){
    super(ctx,env);
    const storage=ctx.storage,sql=storage.sql;
    sql.exec('CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, data TEXT NOT NULL, expires INTEGER NOT NULL)');
    sql.exec('CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires)');
    const store={
      async get(id){return sql.exec('SELECT data FROM sessions WHERE id=?',id).toArray()[0]},
      async put(id,value){
        sql.exec('INSERT INTO sessions (id,data,expires) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,expires=excluded.expires',id,value.data,value.expiresAt.getTime());
        if(await storage.getAlarm()===null)await storage.setAlarm(Date.now()+86400000);
      },
      async del(id){sql.exec('DELETE FROM sessions WHERE id=?',id)}
    };
    this.handle=createOAuthHandler({origin:env.APP_ORIGIN,clientId:env.GOOGLE_CLIENT_ID,clientSecret:env.GOOGLE_CLIENT_SECRET,
      key:Buffer.from(env.TOKEN_ENCRYPTION_KEY,'base64'),store});
  }
  async alarm(){
    this.ctx.storage.sql.exec('DELETE FROM sessions WHERE expires<=?',Date.now());
    const remaining=this.ctx.storage.sql.exec('SELECT 1 FROM sessions LIMIT 1').toArray().length;
    if(remaining)await this.ctx.storage.setAlarm(Date.now()+86400000);
  }
  async fetch(request){
    const responseHeaders=new Headers();
    let status;
    let body=null;
    const input={method:request.method,url:request.url,headers:{origin:request.headers.get('origin'),cookie:request.headers.get('cookie')}};
    const output={
      setHeader:(key,value)=>responseHeaders.set(key,value),
      writeHead:(code,extra={})=>{status=code;for(const [k,v] of Object.entries(extra))responseHeaders.set(k,v)},
      end:payload=>{body=payload??null;}
    };
    await this.handle(input,output);
    return new Response(body,{status:status??500,headers:responseHeaders});
  }
}

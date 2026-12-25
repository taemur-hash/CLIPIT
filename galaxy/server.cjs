/* Optional loopback-only state server. No AI API or OAuth secrets are accepted. */
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const G=require('./engine.js');
const root=path.resolve(__dirname,'..'), port=Number(process.env.PORT||8765);
const stateFile=process.env.GALAXY_STATE_FILE||path.join(os.homedir(),'.clipit-galaxy','workspace.json');
let state=fs.existsSync(stateFile)?JSON.parse(fs.readFileSync(stateFile,'utf8')):G.init();
if(state.schema!==1)throw Error('Unsupported state file');
function persist(next){fs.mkdirSync(path.dirname(stateFile),{recursive:true,mode:0o700});const tmp=stateFile+'.tmp';fs.writeFileSync(tmp,JSON.stringify(next),{mode:0o600});fs.renameSync(tmp,stateFile);state=next}
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json'};
const reply=(res,status,obj)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(obj))};
const server=http.createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://127.0.0.1:'+port);
 if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host))return reply(res,403,{error:'Loopback only'});
 if(req.method==='GET'&&url.pathname==='/api/state')return reply(res,200,{state});
 if(req.method==='POST'&&url.pathname==='/api/command'){
  if(req.headers.origin&&!['http://127.0.0.1:'+port,'http://localhost:'+port].includes(req.headers.origin))return reply(res,403,{error:'Invalid origin'});
  if(!req.headers['content-type']?.startsWith('application/json'))return reply(res,415,{error:'JSON required'});
  let data='';for await(const ch of req){data+=ch;if(data.length>32000)return reply(res,413,{error:'Input too large'})}
  let c;try{c=JSON.parse(data);if(!Number.isInteger(c.expectedVersion))throw Error('Expected version required');const next=G.reduce(state,c);persist(next);return reply(res,200,{state})}catch(e){return reply(res,409,{error:e.message,state})}
 }
 if(req.method!=='GET')return reply(res,405,{error:'Method not allowed'});
 let p=url.pathname==='/'?'/galaxy/index.html':url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname;
 // Serve only recognized static files; never expose state, server source, or dotfiles.
 if(!/^\/(galaxy\/(index\.html|galaxy\.css|engine\.js|ui\.js)|[\w-]+\.(html|js|css|svg|json|webmanifest))$/.test(p))return reply(res,404,{error:'Not found'});
 const f=path.join(root,p);if(!fs.existsSync(f))return reply(res,404,{error:'Not found'});
 res.writeHead(200,{'Content-Type':types[path.extname(f)]||'text/plain','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(fs.readFileSync(f));
 }catch(e){if(!res.headersSent)reply(res,500,{error:'Unexpected server error'});else res.end()}});
server.listen(port,'127.0.0.1',()=>console.log('Galaxy local server: http://127.0.0.1:'+port+'/galaxy/'));

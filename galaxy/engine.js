/* CLIPIT Galaxy: portable, deterministic workflow controller.
   No credentials, model calls, or social publishing in this module. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.Galaxy=api})(globalThis,function(){
'use strict';
const ROLES=[
 ['research','Research','Creator Watch · source evidence',[]],
 ['strategy','Strategy','Director · story and hook',['research']],
 ['production','Production','Create · deliverable and edit',['strategy']],
 ['packaging','Packaging','Title, caption and thumbnail',['strategy']],
 ['qc','Quality control','Rights, accuracy, format and review',['production','packaging']],
 ['publish','Publishing','Approved handoff only',['qc']],
 ['analytics','Analytics','Verified platform metrics',['publish']]
];
const clone=x=>JSON.parse(JSON.stringify(x));
const need=(b,m)=>{if(!b)throw Error(m)};
const str=(s,max=2000)=>{need(typeof s==='string'&&s.trim().length&&s.trim().length<=max,'Enter text within '+max+' characters');return s.trim()};
const id=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const now=()=>new Date().toISOString();
const init=()=>({schema:1,version:0,brands:[],runs:[],events:[]});
const status=(run,task)=>task.state==='queued'&&task.deps.some(x=>run.tasks.find(t=>t.role===x).state!=='done')?'blocked':task.state;
function reduce(old,command){
  const s=clone(old);need(s.schema===1,'Unsupported state');need(command&&typeof command.type==='string','Invalid command');
  if(command.expectedVersion!==undefined)need(command.expectedVersion===s.version,'State changed; refresh and retry');
  const c=command; let msg='',b,run,t;
  if(c.brandId)b=s.brands.find(x=>x.id===c.brandId);
  if(c.runId){run=s.runs.find(x=>x.id===c.runId);need(run,'Campaign not found');b=s.brands.find(x=>x.id===run.brandId);if(c.role)t=run.tasks.find(x=>x.role===c.role)}
  switch(c.type){
  case 'brand.add':{
    const name=str(c.name,80);need(!s.brands.some(x=>x.name.toLowerCase()===name.toLowerCase()),'Brand already exists');
    b={id:id(),name,memory:[],accounts:[],created:now()};s.brands.push(b);msg='Brand created: '+name;break}
  case 'channel.sync':{
    const channelId=str(c.channelId,120), title=str(c.title,180);
    need(/^[A-Za-z0-9_-]+$/.test(channelId),'Invalid channel identifier');
    b=s.brands.find(x=>x.youtubeChannelId===channelId);
    if(!b){
      b={id:id(),name:title,youtubeChannelId:channelId,memory:[],accounts:[{id:id(),platform:'YouTube',handle:title,channelId,connection:'unverified'}],created:now()};s.brands.push(b);
    }else{b.name=title;for(const a of b.accounts)if(a.channelId===channelId)a.handle=title}
    msg='Channel director saved: '+title;break}
  case 'brand.import':{
    const name=str(c.name,180);need(!s.brands.some(x=>x.name.toLowerCase()===name.toLowerCase()),'Director already exists');
    need(Array.isArray(c.memory)&&c.memory.length>0&&c.memory.length<=40,'Import 1–40 guidance entries');
    const memory=c.memory.map(text=>({id:id(),text:str(text,2000),date:now()}));
    b={id:id(),name,memory,accounts:[],created:now()};s.brands.push(b);msg='Imported private director memory: '+name;break}
  case 'brand.memory':need(b,'Select a brand');b.memory.push({id:id(),text:str(c.text),date:now()});msg='Brand guidance saved';break;
  case 'brand.account':{
    need(b,'Select a brand');need(['YouTube','Instagram','TikTok'].includes(c.platform),'Unsupported platform');
    const handle=str(c.handle,120);need(!b.accounts.some(x=>x.platform===c.platform&&x.handle.toLowerCase()===handle.toLowerCase()),'Account already recorded');
    b.accounts.push({id:id(),platform:c.platform,handle,connection:'unverified'});msg='Account recorded, not connected';break}
  case 'run.add':{
    need(b,'Select a brand');run={id:id(),brandId:b.id,brief:str(c.brief),revision:1,created:now(),approval:null,
      tasks:ROLES.map(([role,name,desc,deps])=>({role,name,desc,deps,state:'queued',revision:1,notes:[],output:'',updated:now()}))};
    s.runs.push(run);msg='Controller routed '+ROLES.length+' tasks';break}
  case 'task.start':need(t,'Select a task');need(status(run,t)==='queued','Task is blocked or already active');
    if(t.role==='publish')need(run.approval&&run.approval.revision===run.revision,'Current revision needs explicit approval');
    t.state='running';t.updated=now();msg=t.name+' started';break;
  case 'task.output':need(t,'Select a task');need(t.state==='running','Start a ready task first');need(c.revision===t.revision,'Stale worker output; revision changed');
    need(t.role!=='publish','Publishing requires a verified manual handoff receipt');
    t.output=str(c.text,6000);t.state='done';t.updated=now();msg=t.name+' completed with recorded output';break;
  case 'task.note':need(t,'Select a task');t.notes.push({text:str(c.text),date:now(),kind:'comment'});t.updated=now();msg='Director received comment on '+t.name;break;
  case 'task.revise':{
    need(t,'Select a task');need(t.role!=='publish'&&t.role!=='analytics','Revise pre-publication work, not a published handoff');
    need(run.tasks.find(x=>x.role==='publish').state!=='done','Create a new campaign after publication');
    run.revision++;run.approval=null;
    const affected=new Set([t.role]);for(let i=0;i<run.tasks.length;i++)for(const a of run.tasks)if(a.deps.some(d=>affected.has(d)))affected.add(a.role);
    for(const a of run.tasks)if(affected.has(a.role)){a.revision++;a.state='queued';a.output='';a.updated=now()}
    t.notes.push({text:str(c.text),date:now(),kind:'revision'});msg=t.name+' revision '+t.revision+' · downstream work reset';break}
  case 'run.approve':{
    need(run,'Select a campaign');need(run.tasks.find(x=>x.role==='qc').state==='done','QC must be completed first');
    const account=b.accounts.find(x=>x.id===c.accountId);need(account,'Select an exact target account');
    need(['Private','Unlisted','Public'].includes(c.visibility),'Choose visibility');
    need(c.confirm===true,'Confirm rights, reviewed assets and intended target');
    run.approval={revision:run.revision,accountId:account.id,platform:account.platform,handle:account.handle,visibility:c.visibility,notes:str(c.notes,1000),date:now()};
    msg='Handoff approved · '+account.platform+' '+account.handle+' · '+c.visibility;break}
  case 'publish.receipt':{
    need(t?.role==='publish'&&t.state==='running','Start approved publishing handoff first');
    need(run.approval?.revision===run.revision,'Approval expired');
    const u=new URL(str(c.url,1500));need(u.protocol==='https:','Receipt must be an HTTPS link');
    const domains={YouTube:['youtube.com','youtu.be','studio.youtube.com'],Instagram:['instagram.com'],TikTok:['tiktok.com']};
    need(domains[run.approval.platform].some(d=>u.hostname===d||u.hostname.endsWith('.'+d)),'Receipt platform must match approved account');
    t.output='User-recorded receipt (not independently verified): '+u.href;t.state='done';t.updated=now();msg='Manual publishing receipt recorded';break}
  default:throw Error('Unknown command')
  }
  s.version++;s.events.unshift({id:id(),seq:s.version,date:now(),brandId:b?.id||null,runId:run?.id||null,role:t?.role||null,type:c.type,text:msg});return s;
}
return {ROLES,init,reduce,status};
});

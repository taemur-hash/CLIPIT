'use strict';
const $=id=>document.getElementById(id);
const G=window.Galaxy, KEY='clipit.galaxy.workspace.v1';
let S=G.init(), brandId=null, runId=null, role='controller', remote=false, pending=false, busy=false, selected=false, booted=false, activeChannel=null; const embedded=new URLSearchParams(location.search).has('embedded');
const read=()=>{try{return JSON.parse(localStorage.getItem(KEY))||G.init()}catch{return G.init()}};
const ct=()=>S.brands.find(b=>b.id===brandId);
const cr=()=>S.runs.find(r=>r.id===runId&&r.brandId===brandId);
const el=(tag,text,cls)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;if(cls)a.className=cls;return a};
function note(text){$('notice').textContent=text;$('notice').style.display='block';clearTimeout(note.timer);note.timer=setTimeout(()=>$('notice').style.display='none',4500)}
function btn(text,fn,cls,disabled=false){const b=el('button',text,cls);b.type='button';b.disabled=disabled;b.onclick=fn;return b}
function selectBrand(id){selected=true;brandId=id;runId=S.runs.filter(r=>r.brandId===id).at(-1)?.id??null;role='controller';render()}
function selectRun(id){runId=id;role='controller';render()}
function hydrate(){if(!ct()){brandId=null;selected=false;}if(!cr())runId=S.runs.filter(r=>r.brandId===brandId).at(-1)?.id??null}
async function send(c){
 if(busy)return;busy=true;try{
  if(remote){const res=await fetch('/api/command',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...c,expectedVersion:S.version})});const val=await res.json();if(!res.ok){if(val.state){S=val.state;render()}throw Error(val.error)}S=val.state}
  else if(navigator.locks?.request){await navigator.locks.request(KEY,async()=>{const current=read();S=G.reduce(current,{...c,expectedVersion:S.version});localStorage.setItem(KEY,JSON.stringify(S))})}
  else{const current=read();S=G.reduce(current,{...c,expectedVersion:S.version});localStorage.setItem(KEY,JSON.stringify(S))}
  if(c.type==='brand.add'||c.type==='brand.import'){brandId=S.brands.at(-1).id;selected=true;}
  if(c.type==='channel.sync'&&!selected){brandId=null;runId=null}
  if(c.type==='run.add'){runId=S.runs.at(-1).id;role='controller'}
  hydrate();render();note(S.events[0].text);
 }catch(e){note(e.message);if(!remote){S=read();hydrate();render()}}finally{busy=false}
}
function formField(label,type='textarea',placeholder=''){const f=el('label',label,'label');const x=el(type);x.placeholder=placeholder;f.append(x);return [f,x]}
function panelText(target,text){target.append(el('div',text,'empty'))}
function render(){
 hydrate();const b=ct(),r=cr();$('brandCount').textContent=S.brands.length;
 for(const k of ['brands','accounts','memory','runs','stats','events','nodeDetail','taskActions','approval'])$(k).replaceChildren();
 $('mode').textContent=remote?'LOCAL SERVER · SYNC':'BROWSER WORKSPACE';
 $('directorName').textContent=b?b.name:'Channel directors';
 $('directorHint').textContent=b?'Select a different director to switch its private workspace.':'Choose a channel to open its workflow and specialist team.';
 $('directorTray').hidden=!selected||!b;
 $('directorTray').style.display=selected&&b?'':'none';
 $('memoryPanel').hidden=!selected||!b;
 $('memoryPanel').style.display=selected&&b?'':'none';
 for(const a of S.brands){const label=a.name+(a.youtubeChannelId?(a.youtubeChannelId===activeChannel?.channelId?' · Connected':' · Saved channel'):' · Draft');$('brands').append(btn(label,()=>selectBrand(a.id),'branditem '+(a.id===brandId?'selected':'')))}
 if(!b)panelText($('brands'),'Add a brand to begin.');
 $('addAccount').disabled=!b;$('memoryText').disabled=!b;$('memoryForm').querySelector('button').disabled=!b;$('brief').disabled=!b;$('runForm').querySelector('button').disabled=!b;
 if(b){for(const a of b.accounts){const card=el('div',undefined,'account');card.append(el('strong',a.platform+' · '+a.handle),el('div','Not connected','footnote'));$('accounts').append(card)}if(!b.accounts.length)panelText($('accounts'),'No account records.');
 for(const m of b.memory)$('memory').append(el('div',m.text,'memitem'));if(!b.memory.length)panelText($('memory'),'Nothing saved yet.')}
 $('runTitle').textContent=r?r.brief:'Create a campaign';$('revision').textContent=r?'REV '+r.revision:'No run';
 for(const a of S.runs.filter(a=>a.brandId===brandId))$('runs').append(btn(a.brief,()=>selectRun(a.id),'runbtn '+(a.id===runId?'selected':'')));
 for(const [label,count] of [['Agents',r?.tasks.length||0],['Active',r?.tasks.filter(t=>t.state==='running').length||0],['Complete',r?.tasks.filter(t=>t.state==='done').length||0],['Ready',r?.tasks.filter(t=>G.status(r,t)==='queued').length||0]]){const p=el('div',undefined,'stat');p.append(el('b',count),el('span',label));$('stats').append(p)}
 graph(r);
 const es=S.events.filter(e=>!brandId||e.brandId===brandId);for(const e of es.slice(0,16)){const row=el('div',undefined,'event');row.append(el('span',new Date(e.date).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}),'time'),el('span',e.text));$('events').append(row)}if(!es.length)panelText($('events'),'No activity yet. Events appear when tasks change.');
 inspect(r,b);
}
const NS='http://www.w3.org/2000/svg';function sv(tag,attrs={},text){const a=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))a.setAttribute(k,v);if(text!==undefined)a.textContent=text;return a}
const coords={controller:[360,260],research:[360,63],strategy:[545,112],production:[632,260],packaging:[545,413],qc:[360,462],publish:[175,413],analytics:[88,260]};
const colors={blocked:'#66728f',queued:'#a99aff',running:'#64e5e4',done:'#71e1a2',idle:'#6c7899'};
function graph(r){
 const svg=$('graph');svg.replaceChildren();const defs=sv('defs');const glow=sv('filter',{id:'glow',x:'-100%',y:'-100%',width:'300%',height:'300%'});glow.append(sv('feGaussianBlur',{stdDeviation:5,result:'b'}));const merge=sv('feMerge');merge.append(sv('feMergeNode',{in:'b'}),sv('feMergeNode',{in:'SourceGraphic'}));glow.append(merge);defs.append(glow);svg.append(defs);
 for(let i=0;i<140;i++){const x=(i*83.177+37)%720,y=(i*i*17.673+55)%520;svg.append(sv('circle',{cx:x,cy:y,r:i%9===0?1.45:.65,fill:i%3===0?'#b2a7ff':'#7992bf',opacity:.15+(i%6)*.07}))}
 [94,150,215].forEach((rad,i)=>svg.append(sv('ellipse',{cx:360,cy:260,rx:rad*1.18,ry:rad*.87,fill:'none',stroke:'#7783bf','stroke-dasharray':i===2?'2 7':'1 8',opacity:.20})));
 for(const [key,name,desc,deps] of G.ROLES){const [x,y]=coords[key],t=r?.tasks.find(t=>t.role===key),st=t?G.status(r,t):'idle';const [cx,cy]=coords.controller;
  svg.append(sv('path',{d:'M'+cx+' '+cy+' Q'+(cx+(x-cx)*.5+14)+' '+(cy+(y-cy)*.5-14)+' '+x+' '+y,fill:'none',stroke:colors[st],'stroke-width':st==='running'?1.8:1,opacity:st==='running'?.85:.35,'stroke-dasharray':st==='blocked'?'4 5':''}));
  if(st==='running'&&!matchMedia('(prefers-reduced-motion:reduce)').matches){const a=sv('circle',{r:3,fill:colors.running,filter:'url(#glow)'});a.append(sv('animateMotion',{dur:'2.2s',repeatCount:'indefinite',path:'M'+cx+' '+cy+' Q'+(cx+(x-cx)*.5+14)+' '+(cy+(y-cy)*.5-14)+' '+x+' '+y}));svg.append(a)}
  for(const dep of deps){const [dx,dy]=coords[dep];svg.append(sv('path',{d:'M'+dx+' '+dy+' Q360 260 '+x+' '+y,fill:'none',stroke:'#71829d',opacity:.19,'stroke-width':1}))}
 }
 for(const [key,name] of [['controller',ct()?.name||'Director'],...G.ROLES]){const [x,y]=coords[key],t=r?.tasks.find(t=>t.role===key),st=key==='controller'?'queued':t?G.status(r,t):'idle',color=colors[st],rad=key==='controller'?31:20;
  const node=sv('g',{class:'node',tabindex:0,role:'button','aria-label':name+' '+st,transform:'translate('+x+' '+y+')'});
  node.append(sv('circle',{r:rad+8,fill:'none',stroke:color,'stroke-width':role===key?2:1,opacity:.45,'stroke-dasharray':'3 4'}),sv('circle',{r:rad+2,fill:'#171d37',stroke:color,'stroke-width':role===key?3:1.4,filter:st==='running'?'url(#glow)':''}),sv('circle',{r:rad*.33,fill:color,filter:'url(#glow)'}));
  if(key==='controller')node.append(sv('text',{'text-anchor':'middle',y:4,fill:'#0a1022'},''));
  const ty=y>430?-42:rad+21;node.append(sv('text',{'text-anchor':'middle',y:ty},name),sv('text',{'text-anchor':'middle',y:ty+14,class:'minor'},key==='controller'?'CENTRAL BRAIN':st.toUpperCase()));
  const select=()=>{role=key;graph(r);$('nodeDetail').replaceChildren();$('taskActions').replaceChildren();$('approval').replaceChildren();inspect(r,ct());if(innerWidth<=730)$('nodeName').scrollIntoView({behavior:'smooth',block:'start'})};node.addEventListener('click',select);node.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();select()}});svg.append(node)
 }
}
function inspect(r,b){
 const d=$('nodeDetail'),acts=$('taskActions'),ap=$('approval');const t=r?.tasks.find(x=>x.role===role);
 $('nodeName').textContent=t?t.name:role==='controller'?(b?.name||'Central brain'):G.ROLES.find(x=>x[0]===role)?.[1]||'Central brain';
 if(!r){panelText(d,'Create a campaign to route tasks and inspect real status.');return}
 if(!t){d.append(el('p','The controller routes seven specialist tasks, tracks dependencies, records brand guidance, and applies your revisions. This is a local orchestration prototype, not an active LLM.','desc'));d.append(el('div','Campaign revision '+r.revision+' · '+r.brief,'note'));if(b?.memory.length)for(const m of b.memory.slice(-4))d.append(el('div',m.text,'memitem'))}
 else{
  const st=G.status(r,t);d.append(el('span',st.toUpperCase()+' · REV '+t.revision,'status'),el('p',t.desc,'desc'));
  if(t.deps.length)d.append(el('div','Depends on: '+t.deps.map(x=>r.tasks.find(k=>k.role===x).name).join(', '),'desc'));
  if(t.output)d.append(el('div',t.output,'output'));
  for(const n of t.notes)d.append(el('div',(n.kind==='revision'?'Revision: ':'Comment: ')+n.text,'note'));
  const cmd=(type,extra={})=>send({type,runId:r.id,role:t.role,...extra});
  acts.append(btn('Start task',()=>cmd('task.start'),'wide',st!=='queued'||(role==='publish'&&!r.approval)));
  if(!['publish'].includes(role)){const [wrap,x]=formField('Record specialist output','textarea','Paste evidence, draft, or completed work here');acts.append(wrap,btn('Complete with output',()=>cmd('task.output',{text:x.value,revision:t.revision}),'wide',st!=='running'))}
  else{const [wrap,x]=formField('Manual published URL','input','https://…');acts.append(wrap,btn('Record upload receipt',()=>cmd('publish.receipt',{url:x.value}),'wide',st!=='running'))}
  if(role==='research'){
    const [rw,rx]=formField('Import Creator Watch metadata','textarea','Paste a JSON array of public video records (id, title, creator, published, viewCount)');
    acts.append(rw,btn('Run research tool',()=>{try{const input=JSON.parse(rx.value);if(!Array.isArray(input))throw Error('Expected metadata array');const ideas=window.ClipitDirectorUtils.makeIdeas(input);if(!ideas.length)throw Error('No valid video metadata');cmd('task.output',{text:JSON.stringify({kind:'creator-watch-ideas',ideas},null,2),revision:t.revision})}catch(e){note(e.message)}},'wide',st!=='running'));
  }
  if(role==='strategy')acts.append(btn('Run existing Director tool',()=>{try{const prior=r.tasks.find(x=>x.role==='research').output;let idea;try{idea=JSON.parse(prior).ideas?.[0]}catch{}const plan=window.ClipitDirectorUtils.makePlan(r.brief,idea?.source||null,idea||null);plan.brandGuidance=b.memory.map(m=>m.text);cmd('task.output',{text:JSON.stringify({kind:'director-shot-plan',plan},null,2),revision:t.revision})}catch(e){note(e.message)}},'wide',st!=='running'));
  const [wrap,x]=formField('Message the agent','textarea','Comment or request a change');acts.append(wrap,btn('Send comment',()=>cmd('task.note',{text:x.value}),'wide'),btn('Revise and reset downstream',()=>cmd('task.revise',{text:x.value}),'wide',['publish','analytics'].includes(role)));
  const link={research:'Creator Watch',strategy:'Director',production:'Create / Editor',packaging:'Studio',qc:'Review in Studio',publish:'YouTube Studio'}[role];if(link){const a=el('a','Open '+link,'btn wide');a.href='../index.html';a.target='_blank';a.rel='noopener';acts.append(a)}
 }
 ap.append(el('h2','Publication gate'));
 if(r.approval)ap.append(el('div','Approved handoff: '+r.approval.platform+' · '+r.approval.handle+' · '+r.approval.visibility+' · rev '+r.approval.revision,'note'));
 else if(!b?.accounts.length)panelText(ap,'Record a target account before approving.');
 else{
  const [aw,asel]=formField('Exact target account','select');for(const a of b.accounts){const o=el('option',a.platform+' '+a.handle);o.value=a.id;asel.append(o)}
  const [vw,vs]=formField('Visibility','select');for(const v of ['Private','Unlisted','Public'])vs.append(el('option',v));
  const [nw,n]=formField('Approval note','textarea','Approved asset and caption details');
  const lab=el('label',undefined,'label'),check=el('input');check.type='checkbox';check.style.width='auto';lab.append(check,document.createTextNode(' I confirm rights, final review and exact target.'));
  ap.append(aw,vw,nw,lab,btn('Approve manual handoff',()=>send({type:'run.approve',runId:r.id,accountId:asel.value,visibility:vs.value,notes:n.value,confirm:check.checked}),'primary wide',r.tasks.find(x=>x.role==='qc').state!=='done'));
 }
}
$('addBrand').onclick=()=>{const name=prompt('Brand name');if(name?.trim())send({type:'brand.add',name})};
$('addAccount').onclick=()=>{const platform=prompt('Platform: YouTube, Instagram, or TikTok','YouTube');if(!platform)return;const canonical=['YouTube','Instagram','TikTok'].find(x=>x.toLowerCase()===platform.toLowerCase().trim());if(!canonical)return note('Choose one of the supported platforms.');const handle=prompt('Account handle or channel name (no passwords)');if(handle?.trim())send({type:'brand.account',brandId,platform:canonical,handle})};
$('memoryForm').onsubmit=e=>{e.preventDefault();const text=$('memoryText').value;send({type:'brand.memory',brandId,text}).then(()=>$('memoryText').value='')};
$('runForm').onsubmit=e=>{e.preventDefault();const brief=$('brief').value;send({type:'run.add',brandId,brief}).then(()=>$('brief').value='')};
$('export').onclick=()=>{const a=el('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(S,null,2)],{type:'application/json'}));a.download='clipit-galaxy-workspace.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
window.addEventListener('storage',e=>{if(!remote&&e.key===KEY){S=read();hydrate();render()}});
async function boot(){try{const res=await fetch('/api/state',{headers:{Accept:'application/json'}});if(res.ok&&res.headers.get('content-type')?.includes('application/json')){const v=await res.json();if(v.state?.schema===1){remote=true;S=v.state}}}catch{}
 if(!remote)S=read();hydrate();render();
 if(remote)setInterval(async()=>{if(busy||pending)return;pending=true;try{const r=await fetch('/api/state',{cache:'no-store'});const v=await r.json();if(v.state.version!==S.version){S=v.state;hydrate();render()}}catch{}finally{pending=false}},1500)}
$('importDirector').onchange=async e=>{const f=e.target.files?.[0];if(!f)return;try{if(f.size>100000)throw Error('Director memory file too large');const x=JSON.parse(await f.text());if(x.schema!=='clipit-director-memory-v1')throw Error('Unsupported memory format');await send({type:'brand.import',name:x.name,memory:x.memory})}catch(err){note(err.message)}finally{e.target.value=''}};
let channelPending=null;
async function syncChannel(){if(!booted||busy||!channelPending)return;const c=channelPending;channelPending=null;if(c.channelId){const b=S.brands.find(x=>x.youtubeChannelId===c.channelId);if(!b||b.name!==c.title)await send({type:'channel.sync',channelId:c.channelId,title:c.title})}render()}
if(embedded&&parent!==window)window.addEventListener('message',e=>{if(e.origin!==location.origin||e.source!==parent||e.data?.type!=='clipit:director-channel')return;activeChannel=e.data.channel||null;channelPending=activeChannel||{channelId:null};syncChannel()});
const bootOriginal=boot;bootOriginal().then(()=>{booted=true; if(embedded&&parent!==window)parent.postMessage({type:'clipit:director-ready'},location.origin);syncChannel()});setInterval(syncChannel,1000);

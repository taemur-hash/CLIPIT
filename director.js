/* CLIPIT Director: research-to-storyboard preview. Uses only Creator Watch public metadata. */
(function (root) {
  'use strict';
  function cleanVideo(video) {
    if (!video || !/^[A-Za-z0-9_-]{11}$/.test(String(video.id || ''))) return null;
    var count = Number(video.viewCount);
    return {
      id: video.id,
      title: String(video.title || 'Untitled video').slice(0,200),
      creator: String(video.creator || 'Creator').slice(0,120),
      published: typeof video.published === 'string' ? video.published : '',
      viewCount: video.viewCount === null || video.viewCount === undefined || !Number.isSafeInteger(count) || count < 0 ? null : count,
      url: 'https://www.youtube.com/watch?v=' + video.id
    };
  }
  // Editorial prompts, not a prediction model. Raw public metadata stays attached to each idea.
  function makeIdeas(raw) {
    var videos=(Array.isArray(raw)?raw:[]).map(cleanVideo).filter(Boolean);
    var seen=new Set();
    videos=videos.filter(function(v){if(seen.has(v.id))return false;seen.add(v.id);return true;});
    videos.sort(function(a,b){return (Date.parse(b.published)||0)-(Date.parse(a.published)||0);});
    if (!videos.length) return [];
    var diverse=[], creators=new Set();
    videos.forEach(function(v){if(!creators.has(v.creator)){creators.add(v.creator);diverse.push(v);}});
    var sources=diverse.concat(videos.filter(function(v){return !diverse.includes(v);}));
    var angles=[
      {prefix:'What to know about: ',concept:'Explain one independently verified point in this topic in plain language.',hook:'What is the one thing you should understand about this topic?',duration:'30–45 sec · vertical explainer',direction:'Question → original example → clear takeaway. Use original graphics and permitted footage.'},
      {prefix:'A closer look at: ',concept:'Investigate one assumption or claim raised by this topic; compare it with a reliable source.',hook:'Does the evidence actually support what people assume?',duration:'45–60 sec · vertical evidence check',direction:'Present the question, cite independent evidence, then explain the result without overstating it.'},
      {prefix:'Why this matters: ',concept:'Explore one practical implication of this topic with an original example for the viewer.',hook:'How could this topic affect a decision you make?',duration:'30–60 sec · vertical practical breakdown',direction:'Set up the situation, illustrate a practical consequence, and close with a useful takeaway.'}
    ];
    return angles.map(function(angle,i){
      var source=sources[i%sources.length];
      return Object.assign({},angle,{id:'idea-'+(i+1),title:(angle.prefix+source.title).slice(0,180),source:source});
    });
  }
  function makePlan(idea, reference, editorial) {
    var title = String(idea || '').trim().slice(0,180);
    if (!title) throw Error('Enter your own topic or angle first.');
    var query = title.replace(/[^\p{L}\p{N}\s-]/gu, ' ').trim().split(/\s+/).slice(0,7).join(' ') || 'creative video';
    var pexels = 'https://www.pexels.com/search/videos/' + encodeURIComponent(query) + '/';
    return {
      title: title,
      reference: reference || null,
      editorial: editorial || null,
      shots: [
        {role:'Hook',note:editorial ? editorial.hook : 'Open with an original question about ' + title + '.',link:pexels},
        {role:'Evidence',note:'Show one real example or contrast that you can independently verify.',link:pexels},
        {role:'Payoff',note:'Give your own takeaway. Avoid implying that stock footage proves unsupported claims.',link:pexels}
      ]
    };
  }
  root.ClipitDirectorUtils = {cleanVideo:cleanVideo,makeIdeas:makeIdeas,makePlan:makePlan};
  if (!root.document) return;
  function init() {
    var byId = function (id) {return document.getElementById(id);};
    if (!byId('directorStudio')) return;
    var status=byId('directorStatus'), signals=byId('directorSignals'), topic=byId('directorTopic');
    var build=byId('directorBuild'), pitch=byId('directorPitch'), shots=byId('directorShots');
    var selected=null, selectedIdea=null, plan=null;
    function navigate(screen) {
      if (typeof root.ClipitNavigate === 'function') root.ClipitNavigate(screen);
    }
    function setStatus(text) {status.textContent=text;}
    function updateBuild() {build.disabled=!topic.value.trim();}
    function invalidate() {plan=null;pitch.hidden=true;}
    function drawResults(raw) {
      var ideas=makeIdeas(raw);
      // A new feed invalidates old research, but does not delete the user's editable topic.
      selected=null;selectedIdea=null;invalidate();
      signals.replaceChildren();
      if (!ideas.length) {
        var empty=document.createElement('p');
        empty.textContent='No eligible Creator Watch videos available. Refresh your saved creators or enter your own topic below.';
        signals.append(empty);
        setStatus('No research ideas available. No sample data has been substituted.');
        return;
      }
      var reused=new Set(ideas.map(function(idea){return idea.source.id;})).size<ideas.length;
      ideas.forEach(function (idea,i) {
        var video=idea.source;
        var row=document.createElement('div');row.className='director-signal';
        var heading=document.createElement('strong');heading.textContent='Idea '+String(i+1).padStart(2,'0')+' · '+idea.title;
        var choose=document.createElement('button');choose.type='button';choose.className='secondary director-select';
        choose.textContent='Choose idea '+(i+1);choose.setAttribute('aria-pressed','false');
        choose.onclick=function () {
          selected=video;selectedIdea=idea;invalidate();
          signals.querySelectorAll('.director-select').forEach(function(btn){btn.setAttribute('aria-pressed',btn===choose?'true':'false');});
          topic.value=idea.title;
          updateBuild();
          setStatus('Idea '+(i+1)+' selected. Edit the title into your own words or build the outline.');
        };
        function field(label,value){var p=document.createElement('p');var b=document.createElement('strong');b.textContent=label+': ';p.append(b,document.createTextNode(value));return p;}
        var details=field('YouTube research',video.creator+' · '+video.title+' · '+(video.viewCount===null?'Views unavailable':video.viewCount.toLocaleString('en-US')+' public views')+' · '+(Number.isFinite(Date.parse(video.published))?new Date(video.published).toLocaleDateString():'date unavailable'));
        var link=document.createElement('a');link.href=video.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Open research source';
        row.append(heading,field('Concept',idea.concept),details,field('Opening hook',idea.hook),field('Format',idea.duration),field('Creative direction',idea.direction),link,choose);
        signals.append(row);
      });
      setStatus('3 editorial ideas based on actual Creator Watch metadata. '+(reused?'Some ideas share a source because fewer than three eligible videos were returned. ':'')+'Public view counts are context, not evidence of demand or predicted performance.');
    }
    topic.addEventListener('input',function(){invalidate();updateBuild();});
    root.addEventListener('clipit:watch-results',function(event){drawResults(event.detail && event.detail.videos);});
    build.onclick=function(){
      try {
        plan=makePlan(topic.value,selected,selectedIdea && topic.value.trim()===selectedIdea.title ? selectedIdea : null);
        shots.replaceChildren();
        plan.shots.forEach(function(shot,i){
          var item=document.createElement('li');
          var name=document.createElement('strong');name.textContent=shot.role;
          var description=document.createElement('p');description.textContent=shot.note;
          var link=document.createElement('a');link.href=shot.link;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Find matching Pexels footage';
          item.append(name,description,link);shots.append(item);
        });
        var evidence=byId('directorEvidence');
        evidence.textContent=selected
          ? 'Research inspiration: '+selected.creator+' — '+selected.title+'. '+selected.url+'. Metadata cannot verify the video’s claims or grant reuse rights.'
          : 'Original topic entered manually. No Creator Watch evidence is attached to this draft.';
        pitch.hidden=false;
        setStatus('Story outline built. Review every claim and choose permitted footage before making the cut.');
      }catch(error){setStatus(error.message);}
    };
    byId('directorGoWatch').onclick=function(){navigate('watch');};
    byId('directorGoQuick').onclick=function(){navigate('create');};
    byId('directorGoFootage').onclick=function(){navigate('footage');};
    byId('directorImport').onclick=function(){navigate('create');byId('source')?.click();};
    byId('directorDownloadPlan').onclick=function(){
      if (!plan) return;
      var lines=['CLIPIT Director — editable storyboard', 'Topic: '+plan.title,'',
        'Research: '+(plan.reference ? plan.reference.url : 'No Creator Watch reference'),'',
        'This storyboard is an original-production outline, not a transcript, automatic video analysis, or proof of a trend.',''];
      if (plan.editorial) lines.push('Concept: '+plan.editorial.concept,'Format: '+plan.editorial.duration,'Creative direction: '+plan.editorial.direction,'');
      plan.shots.forEach(function(shot,i){lines.push((i+1)+'. '+shot.role,shot.note,'Search licensed stock: '+shot.link,'');});
      lines.push('Verify each fact. Only use footage you own or have permission to reuse.','The current Quick Clip editor imports one video at a time.');
      var file=new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'});
      var url=URL.createObjectURL(file),a=document.createElement('a');
      a.href=url;a.download='CLIPIT_Director_Shot_Plan.txt';document.body.append(a);a.click();a.remove();
      root.setTimeout(function(){URL.revokeObjectURL(url);},15000);
    };
    root.ClipitDirectorUnsaved=function(){return Boolean(topic.value.trim() || plan);};
    updateBuild();
  }
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})(typeof window!=='undefined'?window:globalThis);

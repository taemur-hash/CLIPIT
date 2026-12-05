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
  function makePlan(idea, reference) {
    var title = String(idea || '').trim().slice(0,180);
    if (!title) throw Error('Enter your own topic or angle first.');
    var query = title.replace(/[^\p{L}\p{N}\s-]/gu, ' ').trim().split(/\s+/).slice(0,7).join(' ') || 'creative video';
    var pexels = 'https://www.pexels.com/search/videos/' + encodeURIComponent(query) + '/';
    return {
      title: title,
      reference: reference || null,
      shots: [
        {role:'Hook',note:'Open with an original question about ' + title + '.',link:pexels},
        {role:'Evidence',note:'Show one real example or contrast that you can independently verify.',link:pexels},
        {role:'Payoff',note:'Give your own takeaway. Avoid implying that stock footage proves unsupported claims.',link:pexels}
      ]
    };
  }
  root.ClipitDirectorUtils = {cleanVideo:cleanVideo,makePlan:makePlan};
  if (!root.document) return;
  function init() {
    var byId = function (id) {return document.getElementById(id);};
    if (!byId('directorStudio')) return;
    var status=byId('directorStatus'), signals=byId('directorSignals'), topic=byId('directorTopic');
    var build=byId('directorBuild'), pitch=byId('directorPitch'), shots=byId('directorShots');
    var selected=null, plan=null;
    function navigate(screen) {
      if (typeof root.ClipitNavigate === 'function') root.ClipitNavigate(screen);
    }
    function setStatus(text) {status.textContent=text;}
    function updateBuild() {build.disabled=!topic.value.trim();}
    function invalidate() {plan=null;pitch.hidden=true;}
    function drawResults(raw) {
      var videos=(Array.isArray(raw)?raw:[]).map(cleanVideo).filter(Boolean);
      signals.replaceChildren();
      if (!videos.length) {
        var empty=document.createElement('p');
        empty.textContent='No eligible Creator Watch videos were returned. You can still enter your own topic below.';
        signals.append(empty);
      } else {
        videos.forEach(function (video) {
          var row=document.createElement('div');row.className='director-signal';
          var choose=document.createElement('button');choose.type='button';choose.className='secondary director-select';
          choose.textContent=video.title;choose.setAttribute('aria-pressed',selected && selected.id===video.id?'true':'false');
          choose.onclick=function () {
            selected=video;invalidate();
            signals.querySelectorAll('.director-select').forEach(function (btn){btn.setAttribute('aria-pressed',btn===choose?'true':'false');});
            if (!topic.value.trim()) topic.value=video.title;
            updateBuild();
            setStatus('Research reference selected: '+video.creator+'. Rewrite the topic in your own words, then build the storyboard.');
          };
          var details=document.createElement('p');
          details.textContent=video.creator+' · '+(video.viewCount===null?'Views unavailable':video.viewCount.toLocaleString('en-US')+' public views')+' · '+(video.published?new Date(video.published).toLocaleDateString():'date unavailable');
          var link=document.createElement('a');link.href=video.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Open research source';
          row.append(choose,details,link);signals.append(row);
        });
      }
      setStatus(videos.length+' eligible long-form videos received from Creator Watch in this browser tab. These are real public metadata, not trend predictions.');
    }
    topic.addEventListener('input',function(){invalidate();updateBuild();});
    root.addEventListener('clipit:watch-results',function(event){drawResults(event.detail && event.detail.videos);});
    build.onclick=function(){
      try {
        plan=makePlan(topic.value,selected);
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

(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const [file, video, fullscreen, start, stop, save, silent, status, sourceInfo] =
    ['file','video','fullscreen','start','stop','save','silent','status','sourceInfo'].map($);
  const media = navigator.mediaDevices;
  const limit = 240 * 1024 * 1024;
  let handle, sourceURL, resultURL, active;
  let busy = false, ready = false;
  const tell = (text, error = false) => {
    status.textContent = text;
    status.classList.toggle('danger', error);
  };

  try {
    if (media?.getDisplayMedia && media?.setCaptureHandleConfig &&
        typeof MediaRecorder === 'function' && typeof MediaStreamTrack !== 'undefined' &&
        MediaStreamTrack.prototype.getCaptureHandle && crypto.randomUUID) {
      const token = crypto.randomUUID();
      media.setCaptureHandleConfig({handle:token, exposeOrigin:true, permittedOrigins:[location.origin]});
      handle = token;
    }
  } catch { /* This browser can still preview the file. */ }

  function controls() {
    file.disabled = busy;
    start.disabled = busy || !ready || !handle;
    fullscreen.disabled = !ready || (!video.requestFullscreen && !video.webkitEnterFullscreen);
    stop.disabled = !active || active.stopping;
    silent.disabled = busy;
  }
  function clearResult() {
    if (resultURL) URL.revokeObjectURL(resultURL);
    resultURL = null;
    save.hidden = true;
    save.removeAttribute('href');
  }
  function closeTracks(stream) {
    stream?.getTracks().forEach(track => track.stop());
  }
  function finish(reason = '') {
    if (!active || active.stopping) return;
    active.reason = reason;
    active.stopping = true;
    if (active.recorder.state !== 'inactive') active.recorder.stop();
    controls();
  }

  file.addEventListener('change', () => {
    if (busy || !file.files[0]) return;
    ready = false;
    sourceInfo.textContent = '';
    if (sourceURL) URL.revokeObjectURL(sourceURL);
    sourceURL = URL.createObjectURL(file.files[0]);
    video.src = sourceURL;
    video.load();
    tell('Opening local video…');
    controls();
  });
  video.addEventListener('loadedmetadata', () => {
    ready = Boolean(video.videoWidth);
    sourceInfo.textContent = ready ? 'Source: ' + video.videoWidth + ' × ' + video.videoHeight : '';
    tell(!ready ? 'This file has no readable video.' : handle ? 'Ready. Seek to your start point, then click Start recording.' :
      'Preview is ready. Use desktop Chrome over HTTPS for tab recording.', !ready || !handle);
    controls();
  });
  video.addEventListener('error', () => {
    ready = false;
    tell('This video couldn’t be opened. Try a local MP4 (H.264) or WebM.', true);
    controls();
  });
  fullscreen.addEventListener('click', async () => {
    try {
      if (video.requestFullscreen) await video.requestFullscreen();
      else video.webkitEnterFullscreen();
    } catch { tell('Full screen isn’t available here. Use the video player’s full-screen control.'); }
  });

  start.addEventListener('click', async () => {
    if (busy || !ready || !handle) return;
    busy = true;
    controls();
    let stream;
    try {
      stream = await media.getDisplayMedia({
        video:{displaySurface:'browser',width:{ideal:3840},height:{ideal:2160},frameRate:{ideal:60}},
        audio:true, preferCurrentTab:true, selfBrowserSurface:'include',
        surfaceSwitching:'exclude', monitorTypeSurfaces:'exclude', systemAudio:'exclude'
      });
      const track = stream.getVideoTracks()[0];
      const identity = track?.getCaptureHandle?.();
      if (identity?.handle !== handle || identity?.origin !== location.origin) {
        throw new Error('Select this CLIPIT Recorder tab. Other tabs, windows and screens aren’t recorded.');
      }
      const hasAudio = stream.getAudioTracks().length > 0;
      if (!hasAudio && !silent.checked) {
        throw new Error('No tab audio was shared. Try again with Share tab audio selected.');
      }
      const {width,height,frameRate} = track.getSettings();
      const mimeType = ['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm']
        .find(type => MediaRecorder.isTypeSupported(type));
      const pixels = width && height ? width * height : 1920 * 1080;
      const videoBitsPerSecond = Math.min(36000000, Math.max(6000000, Math.round(pixels * 5)));
      const recorder = new MediaRecorder(stream, {videoBitsPerSecond,audioBitsPerSecond:160000,...(mimeType ? {mimeType} : {})});
      const result = {recorder,stream,chunks:[],bytes:0};
      recorder.ondataavailable = e => {
        if (!e.data.size) return;
        result.chunks.push(e.data);
        result.bytes += e.data.size;
        if (result.bytes >= limit) finish('The local recording size limit was reached. ');
      };
      recorder.onerror = () => {
        result.reason = 'Chrome interrupted recording. ';
        if (recorder.state !== 'inactive') finish(result.reason);
      };
      recorder.onstop = () => {
        closeTracks(stream);
        active = null;
        busy = false;
        if (result.bytes) {
          clearResult();
          const type = recorder.mimeType || result.chunks[0].type || 'video/webm';
          resultURL = URL.createObjectURL(new Blob(result.chunks,{type}));
          save.href = resultURL;
          save.download = 'clipit-recording-' + new Date().toISOString().replace(/[:.]/g,'-') + (type.includes('mp4') ? '.mp4' : '.webm');
          save.hidden = false;
          tell((result.reason || '') + 'Recording ready to save.');
        } else tell((result.reason || '') + 'No frames were recorded.', true);
        controls();
      };
      track.addEventListener('ended', () => finish(), {once:true});
      track.addEventListener('capturehandlechange', () => {
        if (track.getCaptureHandle?.()?.handle !== handle) finish('Capture stopped because the selected tab changed. ');
      });
      recorder.start(500);
      active = result;
      clearResult();
      if (video.ended) video.currentTime = 0;
      video.play().catch(() => {});
      tell('Recording · ' + (width && height ? width + ' × ' + height : 'browser resolution') +
        (frameRate ? ' · up to ' + Math.round(frameRate) + ' fps' : '') + (hasAudio ? ' · tab audio' : ' · no audio'));
      controls();
    } catch (e) {
      closeTracks(stream);
      busy = false;
      tell(e.name === 'NotAllowedError' ? 'Screen sharing wasn’t started. Click Start recording to try again.' : e.message,true);
      controls();
    }
  });
  stop.addEventListener('click', () => finish());
  video.addEventListener('ended',() => finish());
  window.addEventListener('pagehide',() => closeTracks(active?.stream));
  if (!handle) tell('Video preview works here. Tab recording needs a supported desktop Chrome version.');
  controls();
})();

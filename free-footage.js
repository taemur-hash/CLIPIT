/* CLIPIT Free Footage: Pexels page links only. No API, scraping, remote media fetch or uploads. */
(() => {
  'use strict';
  const STORAGE_PREFIX = 'clipit:free-footage:v1:';
  let fileKey = '';
  let fileName = '';
  let sourceUrl = '';
  let pendingUrl = '';

  const byId = id => document.getElementById(id);
  const source = byId('source');
  const urlField = byId('footageSourceUrl');
  const status = byId('footageSourceStatus');
  const importButton = byId('footageImportFile');
  const saveButton = byId('footageSaveSource');
  const resetButton = byId('footageClearSource');
  const openButton = byId('footageOpenSource');
  const license = 'https://www.pexels.com/license/';

  function fileIdentity(file) {
    if (!file || !file.name) return '';
    return STORAGE_PREFIX + encodeURIComponent(file.name) + ':' + file.size + ':' + (file.lastModified || 0);
  }
  function validatedSource(value) {
    try {
      const u = new URL(String(value || '').trim());
      const parts = u.pathname.split('/').filter(Boolean);
      if (u.protocol !== 'https:' || !['pexels.com','www.pexels.com'].includes(u.hostname.toLowerCase())
          || parts[0] !== 'video' || parts.length < 2) return '';
      u.hash = '';
      return u.href;
    } catch (_) { return ''; }
  }
  function setStatus(message, error) {
    if (!status) return;
    status.textContent = message;
    status.classList.toggle('error', Boolean(error));
  }
  function storageRead(key) {
    try { return validatedSource(localStorage.getItem(key) || ''); }
    catch (_) { return ''; }
  }
  function storageWrite(key, value) {
    try {
      if (value) localStorage.setItem(key,value);
      else localStorage.removeItem(key);
      return true;
    } catch (_) { return false; }
  }
  function sourceParagraph() {
    const p = document.createElement('span');
    p.className = 'footage-provenance';
    const label = document.createElement('span');
    label.textContent = 'Source: ';
    const link = document.createElement('a');
    link.href = sourceUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Pexels video page ↗';
    p.append(label,link);
    return p;
  }
  function licenseNote(clipName) {
    return [
      'CLIPIT AI — Source and license reference',
      'Exported clip: ' + clipName,
      'Imported original: ' + fileName,
      'Pexels source video: ' + sourceUrl,
      'Pexels license: ' + license,
      'Saved: ' + new Date().toISOString(),
      '',
      'This note is a provenance aid, not legal clearance.',
      'Review the actual source video and current Pexels terms before posting.',
      'Keep any additional model/property permissions and platform rules in mind.'
    ].join('\n');
  }
  function downloadNote(name) {
    if (!sourceUrl) return;
    const text = licenseNote(name);
    const url = URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
    const a = document.createElement('a');
    a.href = url;
    a.download = name.replace(/\.(mp4|webm|mov)$/i,'') + '_Pexels_source.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 15000);
  }
  function updateExisting() {
    document.querySelectorAll('#clipList .clip').forEach((card,i) => {
      const first = card.firstElementChild;
      if (first) decorateClipRow(first, null, i);
    });
    document.querySelectorAll('#downloads .downloaditem, #clipList .downloaditem').forEach((card,i) => {
      const name = card.dataset.clipitClipName || ('CLIPIT_Clip_' + (i+1) + '.mp4');
      decorateRenderedCard(card,name);
    });
  }
  function syncSourceUI() {
    if (urlField) urlField.value = sourceUrl || pendingUrl;
    if (openButton) {
      openButton.hidden = !sourceUrl;
      if (sourceUrl) openButton.href = sourceUrl;
    }
    if (resetButton) resetButton.hidden = !sourceUrl;
    updateExisting();
  }
  function fileSelected(file) {
    if (!file) return;
    fileKey = fileIdentity(file);
    fileName = file.name;
    sourceUrl = storageRead(fileKey);
    if (!sourceUrl && pendingUrl) {
      sourceUrl = pendingUrl;
      storageWrite(fileKey,sourceUrl);
    }
    pendingUrl = '';
    syncSourceUI();
    setStatus(sourceUrl
      ? 'Source saved for ' + fileName + '. Every clip from this file can include a Pexels source note.'
      : 'Loaded ' + fileName + '. Paste the individual Pexels video-page URL and select Save source.',false);
  }
  function decorateClipRow(target,_clip,index) {
    if (!target) return;
    let badge = target.querySelector('.footage-provenance');
    if (!sourceUrl) { if (badge) badge.remove(); return; }
    if (!badge) {
      badge = sourceParagraph();
      badge.dataset.clipitProvenance = String(index + 1);
      target.appendChild(badge);
    } else {
      const anchor = badge.querySelector('a');
      if (anchor) anchor.href = sourceUrl;
    }
  }
  function decorateRenderedCard(card,name) {
    if (!card) return;
    card.dataset.clipitClipName = name;
    let row = card.querySelector('.footage-export-source');
    if (!sourceUrl) { if (row) row.remove(); return; }
    if (!row) {
      row = document.createElement('div');
      row.className = 'footage-export-source';
      const caption = sourceParagraph();
      const note = document.createElement('button');
      note.type = 'button'; note.className = 'quiet';
      note.textContent = '↓ Download source note';
      note.addEventListener('click',() => downloadNote(card.dataset.clipitClipName));
      row.append(caption,note);
      card.appendChild(row);
    } else {
      const anchor = row.querySelector('a');
      if (anchor) anchor.href = sourceUrl;
    }
  }
  function navigateToCreate() {
    if (typeof window.ClipitNavigate === 'function') {
      window.ClipitNavigate('create');
      return;
    }
    const mobileCreate = document.querySelector('.mobile-nav button[data-screen="create"]');
    if (mobileCreate) mobileCreate.click();
  }
  if (importButton) importButton.addEventListener('click',() => {
    if (!source) return;
    const entered = validatedSource(urlField?.value || '');
    if (entered && (!fileKey || entered !== sourceUrl)) pendingUrl = entered;
    navigateToCreate();
    // Directly within user gesture: works with Chrome's Android file picker.
    source.click();
  });
  if (saveButton) saveButton.addEventListener('click',() => {
    const raw = urlField?.value || '';
    const validated = validatedSource(raw);
    if (!validated) {
      setStatus('Enter the URL of an individual Pexels video (https://www.pexels.com/video/…). Search-result URLs are not a source record.',true);
      return;
    }
    if (!fileKey) {
      pendingUrl = validated;
      setStatus('Video URL ready. Tap Import downloaded MP4 to choose the matching file and save its source.',false);
      return;
    }
    if (!storageWrite(fileKey,validated)) {
      setStatus('Browser storage is unavailable. Your source link is kept only in this tab; download a source note before closing.',true);
    } else {
      setStatus('Source saved for ' + fileName + '. It will be restored when you select the same file again.',false);
    }
    sourceUrl = validated;
    syncSourceUI();
  });
  if (resetButton) resetButton.addEventListener('click',() => {
    if (fileKey) storageWrite(fileKey,'');
    sourceUrl = ''; pendingUrl = ''; syncSourceUI();
    setStatus('Source record cleared for this file.',false);
  });
  source?.addEventListener('change',e => {
    const file = e.target.files?.[0];
    if (file) fileSelected(file);
  });
  window.ClipitFootage = { decorateClipRow, decorateRenderedCard, validatedSource };
})();

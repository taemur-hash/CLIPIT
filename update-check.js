/* CLIPIT update detector: snapshots static file headers without any backend. */
(() => {
  'use strict';
  const CHECK_INTERVAL = 10 * 60 * 1000;
  // HEAD bypasses our GET-only service worker cache.
  const WATCH_FILES = [
    'index.html','sw.js','update-check.js',
    'mobile-ui.js','desktop-ui.js','creator-watch.js','context_engine.js','free-footage.js','director.js',
    'mobile-ui.css','desktop-ui.css','creator-watch.css','free-footage.css','director.css',
    'preview.html','watch.html','GUIDE.html','PRIVACY.html','manifest.webmanifest'
  ];
  const signatures = new Map();
  let checking = false;
  let baselineVersion = null;
  let dismissedVersion = null;
  let presentedVersion = null;
  let notice = null;
  const style = document.createElement('style');
  style.textContent = `
    #clipit-update-banner{position:fixed!important;z-index:2147483000;bottom:calc(18px + env(safe-area-inset-bottom,0px));left:50%;transform:translateX(-50%);width:min(430px,calc(100vw - 24px));background:#1c2838;color:#eef5ff;border:1px solid #8bcdbd;border-radius:15px;padding:15px 17px;box-shadow:0 12px 40px #000a;font:14px/1.5 system-ui,-apple-system,sans-serif;text-align:left}
    #clipit-update-banner[hidden]{display:none!important}
    #clipit-update-banner strong{display:block;font-size:15px;margin-bottom:3px}
    #clipit-update-banner p{color:#c7d9e4;margin:0 0 11px;font-size:12px}
    #clipit-update-banner .clipit-update-actions{display:flex;flex-wrap:wrap;gap:9px}
    #clipit-update-banner button{width:auto!important;min-height:40px;margin:0!important;padding:9px 14px;border-radius:9px;font:600 13px system-ui,-apple-system,sans-serif;cursor:pointer}
    #clipit-update-now{background:#93e0c9;color:#0c2923;border:1px solid #93e0c9}
    #clipit-update-later{background:transparent;color:#dce6ec;border:1px solid #637789}
    @media(max-width:820px){#clipit-update-banner{bottom:calc(79px + env(safe-area-inset-bottom,0px))}}
  `;
  document.head.appendChild(style);


  function showNotice(version) {
    if (version === dismissedVersion) return;
    presentedVersion = version;
    if (!notice) {
      notice = document.createElement('aside');
      notice.id = 'clipit-update-banner';
      notice.setAttribute('role','status');
      notice.setAttribute('aria-live','polite');
      notice.innerHTML = '<strong>New CLIPIT update available</strong><p>A newer version is ready. Save any unfinished edits before refreshing.</p><div class="clipit-update-actions"><button type="button" id="clipit-update-now">Refresh now</button><button type="button" id="clipit-update-later">Later</button></div>';
      document.body.appendChild(notice);
      const copy = notice.querySelector('p');
      notice.querySelector('#clipit-update-later').addEventListener('click', () => {
        // Dismiss only this file-signature version, not subsequent releases.
        dismissedVersion = presentedVersion;
        notice.hidden = true;
      });
      notice.querySelector('#clipit-update-now').addEventListener('click', () => {
        const guard = typeof window.ClipitUpdateSafety === 'function'
          ? window.ClipitUpdateSafety() : { busy: false, hasUnsavedWork: true };
        if (guard.busy) {
          copy.textContent = 'An export or YouTube upload is in progress. Finish it before refreshing.';
          return;
        }
        if (guard.hasUnsavedWork && !window.confirm('Refreshing will clear unsaved clips and editing work in this tab. Save or download your work first. Refresh anyway?')) return;
        window.location.reload();
      });
    }
    notice.hidden = false;
  }

  async function signature(file) {
    const url = new URL('./' + file, document.baseURI);
    const response = await fetch(url, {method:'HEAD',cache:'no-store'});
    if (!response.ok) return null;
    const etag = response.headers.get('etag');
    if (etag) return 'etag:' + etag;
    const modified = response.headers.get('last-modified');
    if (modified) return 'modified:' + modified + '|size:' + (response.headers.get('content-length') || '');
    return null;
  }

  async function checkForUpdates() {
    if (checking || !navigator.onLine || document.hidden) return;
    checking = true;
    try {
      const results = await Promise.all(WATCH_FILES.map(async file => {
        try { return [file,await signature(file)]; } catch (_) { return [file,null]; }
      }));
      let usable = 0;
      for (const [file, value] of results) {
        if (!value) continue;
        usable++;
        signatures.set(file,value);
      }
      if (!usable) return; // Network and server failures aren't updates.
      const version = JSON.stringify([...signatures.entries()].sort(([a],[b]) => a.localeCompare(b)));
      if (baselineVersion === null) { baselineVersion = version; return; }
      if (version !== baselineVersion && version !== dismissedVersion) {
        if (version !== presentedVersion || !notice || notice.hidden) showNotice(version);
      } else if (notice && !notice.hidden) {
        notice.hidden = true;
      }
    } finally { checking = false; }
  }

  if ('serviceWorker' in navigator) {
    const controlledAtStart = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (controlledAtStart) checkForUpdates();
    });
  }
  window.setInterval(checkForUpdates,CHECK_INTERVAL);
  window.addEventListener('online',checkForUpdates);
  window.addEventListener('focus',checkForUpdates);
  document.addEventListener('visibilitychange',() => {
    if (!document.hidden) checkForUpdates();
  });
  // Test seam: no external effects except the same HEAD checks as the timer.
  window.ClipitUpdateCheck = {checkNow:checkForUpdates};
  checkForUpdates();
})();

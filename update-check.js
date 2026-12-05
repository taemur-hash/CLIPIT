/* CLIPIT update detector. Static GitHub Pages compatible: no paid backend needed. */
(() => {
  'use strict';
  const CHECK_INTERVAL = 10 * 60 * 1000;
  // HEAD requests bypass CLIPIT's GET-only service worker cache.
  // Watching the shipped files avoids maintaining a version string by hand.
  const WATCH_FILES = [
    'index.html', 'sw.js', 'update-check.js',
    'mobile-ui.js', 'desktop-ui.js', 'creator-watch.js', 'context_engine.js',
    'mobile-ui.css', 'desktop-ui.css', 'creator-watch.css',
    'preview.html', 'watch.html', 'GUIDE.html', 'PRIVACY.html', 'manifest.webmanifest'
  ];
  const signatures = new Map();
  let checking = false;
  let initialized = false;
  let notified = false;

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

  function showNotice() {
    if (notified) return;
    notified = true;
    const notice = document.createElement('aside');
    notice.id = 'clipit-update-banner';
    notice.setAttribute('role', 'status');
    notice.setAttribute('aria-live', 'polite');
    notice.innerHTML = '<strong>New CLIPIT update available</strong><p>A newer version is ready. Save any unfinished edits before refreshing.</p><div class="clipit-update-actions"><button type="button" id="clipit-update-now">Refresh now</button><button type="button" id="clipit-update-later">Later</button></div>';
    document.body.appendChild(notice);
    const copy = notice.querySelector('p');
    notice.querySelector('#clipit-update-later').addEventListener('click', () => {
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

  async function signature(file) {
    const url = new URL('./' + file, document.baseURI);
    const response = await fetch(url, { method: 'HEAD', cache: 'no-store' });
    if (!response.ok) return null;
    const etag = response.headers.get('etag');
    if (etag) return 'etag:' + etag;
    const modified = response.headers.get('last-modified');
    if (modified) return 'modified:' + modified + '|size:' + (response.headers.get('content-length') || '');
    return null;
  }

  async function checkForUpdates() {
    if (checking || !navigator.onLine || document.hidden || notified) return;
    checking = true;
    try {
      const results = await Promise.all(WATCH_FILES.map(async file => {
        try { return [file, await signature(file)]; }
        catch (_) { return [file, null]; }
      }));
      let changed = false;
      let usable = 0;
      for (const [file, value] of results) {
        if (!value) continue; // Offline, missing or unsupported HEAD responses are not updates.
        usable += 1;
        const previous = signatures.get(file);
        if (initialized && previous && previous !== value) changed = true;
        signatures.set(file, value);
      }
      if (usable > 0) initialized = true;
      if (changed) showNotice();
    } finally { checking = false; }
  }

  // Service worker changes can be detected independently of the file checks.
  if ('serviceWorker' in navigator) {
    const controlledAtStart = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (controlledAtStart) showNotice();
    });
  }
  window.setInterval(checkForUpdates, CHECK_INTERVAL);
  window.addEventListener('online', checkForUpdates);
  window.addEventListener('focus', checkForUpdates);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) checkForUpdates();
  });
  checkForUpdates();
})();

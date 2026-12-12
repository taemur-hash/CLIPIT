/* Only the explicit production release manifest can trigger an update. */
(() => {
  'use strict';
  const CHECK_INTERVAL = 10 * 60 * 1000;
  const dismissedKey = 'clipit.release.dismissed.v1';
  const parseId = value => typeof value === 'string' && /^[1-9][0-9]{0,11}$/.test(value)
    ? Number(value) : 0;
  const running = parseId(document.querySelector('meta[name="clipit-release"]')?.content);
  if (!running) return;
  let checking = false;
  let dismissedVersion = 0;
  try { dismissedVersion = parseId(localStorage.getItem(dismissedKey)); } catch {}
  let presentedVersion = 0;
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
    if (version <= Math.max(running, dismissedVersion)) return;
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
        // Persist across launches, but never dismiss a newer release.
        dismissedVersion = presentedVersion;
        try { localStorage.setItem(dismissedKey, String(dismissedVersion)); } catch {}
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

  async function checkForUpdates() {
    if (checking || !navigator.onLine || document.hidden) return;
    checking = true;
    try {
      const response = await fetch(new URL('./release.json', document.baseURI), {cache:'no-store'});
      if (!response.ok) return;
      const manifest = await response.json();
      const published = manifest?.schema === 1 ? parseId(manifest.releaseId) : 0;
      if (!published) return;
      try { dismissedVersion = Math.max(dismissedVersion, parseId(localStorage.getItem(dismissedKey))); } catch {}
      if (published > Math.max(running, dismissedVersion)) {
        if (published !== presentedVersion || !notice || notice.hidden) showNotice(published);
      } else if (notice) notice.hidden = true;
    } catch { /* Offline, transient failure or a not-yet-published manifest. */ }
    finally { checking = false; }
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
  // Test seam: use the same release lookup as the timer.
  window.ClipitUpdateCheck = {checkNow:checkForUpdates};
  checkForUpdates();
})();

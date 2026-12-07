# CLIPIT Studio — Google OAuth verification submission kit
Prepared December 5, 2026. **Draft for project-owner review.** Not a claim of Google approval or submission.

## Current evidence
- App: CLIPIT Studio, also presented as CLIPIT AI.
- Production homepage: https://taemur-hash.github.io/CLIPIT/
- Privacy page: https://taemur-hash.github.io/CLIPIT/PRIVACY.html
- Terms page, once this draft is merged: https://taemur-hash.github.io/CLIPIT/TERMS.html
- Google Cloud project shown in owner's screenshots: CLIPIT Studio.
- Audience: **External**, **In production**, screenshot shows **2 / 100** OAuth users and warning **App requires verification**.
- Existing Google Web client ID is embedded in index.html (public identifier, *not* a secret); JS origin should be https://taemur-hash.github.io (no path).
- Code requests exactly three OAuth scopes in `index.html`. Read the live Data Access page and compare before submitting.
- A second YouTube channel and Creator Watch have been tested by the owner. A successful sign-in under a different YouTube *channel* does not alone prove sign-in with a separate non-tester Google *account*.

## Proposed description for Google verification form
"CLIPIT Studio is a browser-based short-form video editor and YouTube creator companion. A user selects authorized local video files, previews and trims clips, adds overlays and captions, and exports the result locally. Connecting a YouTube channel is optional. After the user explicitly grants permission, CLIPIT displays that channel's details, subscriptions, recent uploads, and aggregate analytics, offers Creator Watch for up to three subscribed creators, and permits an optional user-confirmed upload of a finished video. The app does not download YouTube audiovisual content or upload media to YouTube automatically. The app is a static, browser-run frontend hosted on GitHub Pages."

## Requested scope justifications — paste into corresponding fields
1. `https://www.googleapis.com/auth/youtube.readonly`
   "Required to display information for the account the user connects: their YouTube channel details and statistics; the list of channels they subscribe to in Creator Watch; and read-only metadata for those creators' recent videos. CLIPIT uses official YouTube Data API read operations including channels.list, subscriptions.list, playlistItems.list, and videos.list. Read permission allows the user to discover creators and review their own account information without giving the app permission to alter subscriptions or download YouTube media."

2. `https://www.googleapis.com/auth/yt-analytics.readonly`
   "Required to display aggregate performance metrics for the connected user's YouTube channel in the YouTube Studio dashboard. CLIPIT uses the YouTube Analytics reports endpoint to request daily views, watch minutes, and subscribers gained for the date range selected by the user. This permission is read-only and does not access monetary analytics or edit channel data."

3. `https://www.googleapis.com/auth/youtube.upload`
   "Required to upload a video that the user has selected or created in the CLIPIT editor to the YouTube channel they authorized. The user must first choose a clip and review its title, description, visibility, made-for-kids selection, and rights confirmation, then explicitly press Confirm upload. CLIPIT submits the video directly from the browser to the official YouTube Data API videos.insert upload endpoint; it does not initiate uploads silently or in the background."

**Scope-minimization note:** Each scope maps to a visible feature of the current app. Do not claim analytics or publishing work without permission; Google can require scope reduction or incremental authorization if it determines a scope is not needed for the initial user flow.

## Verification Centre actions — owner-only
1. Open https://console.cloud.google.com/auth/verification in the **CLIPIT Studio** project, then inspect the actionable findings. Record exact unmet items; do not assume the draft is ready to submit until the checks pass.
2. In **Branding** confirm app name, user support email, and developer email. Set homepage and privacy policy to the live URLs above. Add Terms URL **only after TERMS.html is approved, merged and publicly accessible**. Ensure the project owner's support email in draft documents is approved for public display.
3. In **Data access**, confirm declared scopes match the 3 scope strings used in `index.html` exactly.
4. **Domain ownership**: Google requires Search Console ownership for every authorized domain in Branding and credential configuration. The owner screenshot showed both `taemur-cell.github.io` and `taemur-hash.github.io`. Check https://search.google.com/search-console/ with a Google account that is also a Cloud project Owner/Editor. Consider a URL-prefix property such as `https://taemur-hash.github.io/` with HTML-tag verification if you control a user-site root; OAuth verification must actually recognize ownership. A URL-prefix property for only `/CLIPIT/` may not suffice for the authorized `taemur-hash.github.io` origin. **Do not delete the old domain or origin silently**: removing it can stop OAuth on the original backup site. If Google will not accept control of the shared GitHub Pages domain, a personally controlled custom domain is a fallback and may involve a registration cost.
5. Ensure policy and terms pages, if supplied, are accessible to someone who is not logged in. Homepage should visibly describe functionality and link to the same privacy URL registered with Google.
6. Prepare a **demo recording** and provide Google a shareable YouTube or Google Drive URL. Show all scopes, Google consent and actual feature use; do not invent a demo recording or claim submission if not performed.
7. Complete form fields and click **Submit for Verification** in Google Cloud; follow questions from Google in the project's developer-contact inbox. The connected GitHub integration cannot click Google Cloud Console or submit as project owner.

## Demo video shot list (record the actual application, English consent screen)
- Start on https://taemur-hash.github.io/CLIPIT/ and briefly show local video editor & privacy policy link.
- Choose YouTube Studio → **Connect YouTube channel**. Show Google account selection, full OAuth consent screen with the same exact three permission scopes. Avoid filming passwords or private messages.
- Complete consent and show the connected channel dashboard & recent uploads (youtube.readonly).
- Open Creator Watch, import subscriptions, select up to three favorites, show recent long uploads metadata (youtube.readonly).
- Return to YouTube Studio, select an analytics time range, display daily views/estimated minutes watched/subscribers gained (yt-analytics.readonly).
- Choose an original test clip, show YouTube upload review (title, description, Private visibility, audience flag, rights checkbox). Press Confirm upload, show completion and verify the private video appears in YouTube Studio (youtube.upload). Upload only to a channel controlled by the reviewer/demo creator.
- Open **Disconnect session** and note that the app allows the user to revoke access.

## Actual-app data handling to keep consistent with policy
- Browser stores OAuth token only in memory until disconnect / reload. Public client ID may be stored in localStorage.
- Creator Watch stores favorites/seen video IDs in localStorage by channel ID; clearing site data clears it. Disconnect may leave those preferences saved on the device.
- Direct API requests from browser to YouTube Data and Analytics API. Direct uploads only after user confirmation.
- Optional Colab + Google Drive analysis is manual, separate from browser-connected YouTube flow.
- No backend under developer control, no TikTok integration, no third-party YouTube video downloader.

## Before final submission: checks still requiring owner input
- [ ] Domain ownership is marked verified for **every** authorized domain, or obsolete domains are removed only after owner agreement.
- [ ] Owner approves publicly displayed support email and exact privacy/terms wording.
- [ ] Privacy and Terms policy draft merged to main, links opened successfully in incognito.
- [ ] Google Branding and client settings match those live URLs and origin.
- [ ] Google Data Access scope list matches runtime scopes.
- [ ] Demo video captured and shared with Google.
- [ ] Google Verification Centre form submitted; record confirmation/reference.
- [ ] Google review outcome received; ensure public sign-in without warning and app user cap removed.

Official guidance:
- https://support.google.com/cloud/answer/13464321
- https://support.google.com/cloud/answer/13461325
- https://support.google.com/cloud/answer/13804565
- https://support.google.com/cloud/answer/15549049
- https://support.google.com/cloud/answer/13804266
- https://support.google.com/cloud/answer/13463817

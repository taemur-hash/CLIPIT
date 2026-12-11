# Persistent YouTube connection (preview, not deployed)

This is a separate same-origin opt-in build. GitHub Pages cannot run the token server; the existing browser OAuth stays available there. The pilot serves the CLIPIT frontend and its /api/youtube routes from the same HTTPS origin. Never enter Google secrets on GitHub Pages, in this repo, or in chat.

## Deploy for a private pilot
1. Use a Google Cloud project you control. Enable YouTube Data API v3, YouTube Analytics API, Cloud Run, Secret Manager and a Firestore Native database. Confirm billing and region free-tier eligibility before enabling services. Set Cloud Run request-based billing, zero minimum instances and one maximum instance. The preview serializes token changes within one server instance; production scaling needs a distributed session lock. Do not expose this pilot to a wider launch before reviewing abuse controls, privacy disclosure, costs and OAuth verification.
2. Create a dedicated runtime service account with only the required Firestore read/write access and Secret Manager access to the Google client secret and a randomly generated 32-byte base64 token-encryption key. Keep these secrets stable across deploys. No account secrets, refresh tokens, or service-account files belong in browser storage or the repository.
3. Build the preview with Dockerfile.youtube from the repository root. Private pilot: use an owner-limited access layer where available. Use the final exact HTTPS Cloud Run service origin for APP_ORIGIN and register its exact /api/youtube/callback redirect URI on a Google Web OAuth client. Set GOOGLE_CLIENT_ID as configuration and inject GOOGLE_CLIENT_SECRET and TOKEN_ENCRYPTION_KEY from Secret Manager. Do not log callback queries or Google token responses.
4. Open the HTTPS service, connect one test channel, reload the page on the same browser, and check that the connection survives more than an hour with automatic refresh. Then disconnect and verify that the server session is gone and Google access was revoked; if Google revocation fails, manually remove the grant from Google Account. No upload needed for the test.
5. Firestore uses clipitYoutubeSessions; configure expiring session cleanup (Firestore TTL deletions are separately billable, or remove expired records with a reviewed maintenance job). Sessions use an opaque HttpOnly Secure cookie and encrypted credentials server-side. This preview keeps a browser session for up to 180 days, not indefinitely. Google can revoke permissions, apply testing-mode expiry, or request sign-in again; clearing cookies requires reconnecting. Reconsider minimum OAuth scopes before a public launch.

The persistent connection preserves Creator Watch across token expiry while the page can run. This does not implement background phone push, unattended downloads, or automatic publishing. Validate without Google credentials with: node --test youtube-backend/server.test.mjs.

## Cloudflare Workers Free (recommended for no overage)

Prepare the app at the repository root with Node 24 and Wrangler 4:
```sh
node youtube-backend/stage-worker-assets.mjs
npx wrangler@4.173.1 deploy --dry-run --config wrangler.youtube.jsonc
```

1. Use an account on **Workers Free**; don't select a paid plan. Authorize Wrangler on your own workstation (npx wrangler@4.173.1 login), or connect only this repository in Workers Builds. Select the preview branch, set the build command to node youtube-backend/stage-worker-assets.mjs, and use npx wrangler@4.173.1 deploy --config wrangler.youtube.jsonc as the deploy command. Enable the free workers.dev subdomain if you are asked. The first deployment serves the app but leaves the OAuth backend unconfigured. For a private pilot, restrict access to the intended testers; do not replace the public site's origin yet.
2. From the deployed Worker, copy the exact HTTPS origin with no trailing slash. In the intended Google Cloud project, add that origin and its /api/youtube/callback URL to the intended Web OAuth client. Preserve the existing GitHub Pages authorized origins and redirects. Keep the consent screen in the intended environment and verify sensitive-scope requirements.
3. In Worker Settings → Variables and Secrets, set APP_ORIGIN and GOOGLE_CLIENT_ID. Add GOOGLE_CLIENT_SECRET and TOKEN_ENCRYPTION_KEY as **encrypted Secrets**, not as plaintext variables. Generate a 32-byte base64 key locally, for example with openssl rand -base64 32, and keep it stable. No secrets in commits, build logs, chat, or browser storage.
4. Using the HTTPS Worker URL in Chrome, open YouTube Studio, authorize the intended channel, reload, and test access after token expiry and then Disconnect. Document the expected reconnection cases. Do not upload a video as part of this check.

SQLite Durable Objects hold encrypted session records, expire stale sessions, and serialize refresh/disconnect on one object for this small pilot. The site and OAuth routes use the same origin. Cloudflare free limits stop service rather than charge for additional requests on the free plan. This does not add unattended notification delivery or posting.

References: https://developers.cloudflare.com/workers/platform/pricing/ , https://developers.cloudflare.com/durable-objects/platform/pricing/ .

# CLIPIT Galaxy — controller pilot (not a production release)
Open **Galaxy** from the existing CLIPIT header or open `galaxy/index.html` on the same static host. The existing studio stays intact. The private preview is an independent browser-local workspace. The board displays actual task states; orbit pulses appear only when a task is marked running. No view counts are simulated.

## What works
- Multiple brand workspaces, account records (not authenticated), brand guidance, independent campaigns.
- Controller creates a dependency graph: research → strategy → production and packaging (parallel ready) → QC → approved handoff → analytics.
- Inspect every node; start ready tasks, attach actual outputs, leave comments, explicitly revise and invalidate dependent work. Stale worker output is rejected by revision. Separate approval for exact target and visibility; no upload is performed by Galaxy.
- Existing CLIPIT Director routines can process user-supplied Creator Watch metadata and produce a shot plan with brand guidance. Other specialist work is manual at this stage; passing the QC node means an operator recorded QC, not that an independent AI has verified content.
- Same-origin tabs sync browser state. Browser storage stays local; export JSON for records. Use the optional local server for authoritative state across tabs/clients on one computer.

## Optional local state server
Requires Node 18+ (no npm dependencies). From the repo root:
```
node galaxy/server.cjs
```
Open http://127.0.0.1:8765/galaxy/. The server is loopback-only and stores state outside the repository at ~/.clipit-galaxy/workspace.json. Change PORT or GALAXY_STATE_FILE only when needed. Commands use optimistic version checking; stale updates receive a conflict. Never expose this development server to the Internet. For production, add real authentication, tenant authorization, database transactions, encryption, and privacy controls.

## Next integration milestones
1. A private hosted API (authenticated users, brand-scoped access, SQL/event journal, secure OAuth refresh-token vault). A phone and desktop subscribe to the same events. No keys or tokens in the static web app/public Git.
2. Provider-neutral agent runner with retry and time/budget limits; model-backed workers read only authorized brand memory and receive explicit task revisions. Expose task/event tools for the director rather than assuming ChatGPT history transfers automatically.
3. Use the existing Watch/Director/Context AI/Create tools as bounded adapters; move heavy transcription/rendering to owned workers. Existing context scoring and Director are rule-based, not full autonomous AI.
4. Separate publishing adapters for YouTube, Instagram, TikTok (each requires account permissions, supported API access, exact destination, reviewed media/metadata and appropriate approval). Idempotent publishing, retries and verified platform receipt. No automatic public posting in this pilot.
5. Measure proof runs with one authorized video and one brand, then expand; architecture/Blender can use the same versioned task contract without sharing brand credentials.

## Risks and controls
No fabricated engagement or unverified content sources. Keep project data and access tokens private; do not commit credentials. Models may make things up; QC needs evidence and rights review. Editing an upstream task revokes linked approval and clears dependent outputs. A published campaign cannot be revised retrospectively; create a new campaign. The server does not authenticate or connect the real user's accounts; it is intentionally restricted to localhost.

## Director integration preview
The current application Director pane embeds Galaxy. It lists saved channel directors; choosing a name reveals its workflow tray. The parent passes the actively authorized YouTube channel's stable ID and title, never access tokens. A saved channel is not necessarily connected; account records remain unverified for any publishing handoff. Draft directors can be created before a channel is connected. A draft is not automatically merged with a connected channel. The optional private memory import accepts a local JSON file with schema "clipit-director-memory-v1", name, and 1–40 memory strings (each at most 2000 characters). No private brand presets should be committed to this public repository. Independent tasks and memory are stored locally. Agent execution, external tool adapters, custom role graphs and multi-account authentication are still future work.

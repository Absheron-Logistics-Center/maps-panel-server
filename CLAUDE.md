# Map-Panel-Server: guide for Claude (read this first)

This file is written for an AI assistant (Claude) that receives this project as a zip in a new chat
and has no memory of earlier chats. Read it fully before changing anything. The full history of
what was built is in `CHANGELOG.md`. Keep both files up to date (see "After every change" below).

## What this is

A process-map panel for **Absheron Logistics Center** (ALM). The UI language is **Azerbaijani**.
Owner: Kenan Musali (he is the "developer" account). Sections:

| Section (UI name) | key | What it holds |
|---|---|---|
| İş axışları | `diagrams` | Swim-lane process diagrams (lanes, nodes, arrows) + their hesabat (report table) |
| Normativ sənədlər | `files` | PDF/Word/Excel documents + hesabat |
| Şablonlar | `templates` | Template files + hesabat |
| Vəzifə təlimatları | `jobs` | Job descriptions per Struktur vahidi / bölmə / Vəzifə + hesabat |

It runs in two places that share **one MongoDB**:
1. **Vercel** (deployed by GitHub push). Repo: https://github.com/Absheron-Logistics-Center/maps-panel-server
2. **The owner's own Windows server** (`172.25.60.81`, served under `/maps-panel`, Windows service
   `MapsPanel`). This one is updated with **update zips** through the in-app updater (see below).

## The owner's rules (always follow)

- **Never remove features** to make something work. Every feature must keep working (no mocks).
- **No em dashes** (the long dash) anywhere: UI text, notes, messages, docs. Use commas, colons or brackets.
- UI text is Azerbaijani, plain and short. Release notes too.
- **Do not push to GitHub** unless he asks.
- Never put `data/`, `.env*`, `node_modules`, `frontend/dist`, `frontend/versions` in a package.
- Never test against his live data. Make a separate test copy (see "Testing").
- He writes fast with typos; read the screenshots carefully, they show what he means.
- Deliver every change as an **update zip** and say it like this:
  `public update: map-panel-X.Y.Z.zip / developer update: map-panel-X.Y.Z.zip (same file)`
  followed by a short list of what changed. Each zip contains the whole current code, so one zip is
  enough even if he skipped versions.

## Stack and layout

```
backend/            Express (ESM). server.js = small supervisor that runs app.js as a child
  app.js            all routes mounted here, section guards, static frontend, per-user UI versions
  routes/           auth, users (accounts), processes (diagrams + Home list), sheets (hesabat),
                    pdfs, templates, jobs, labels (UI text editor), settings, ai, system (updater),
                    presence (live cursors, live view), activity (screen time)
  services/         store.js (Mongo + data/ mirror), accounts.js (roles, access), updater.js,
                    uiVersions.js (per-user frontend version), paths.js, sheetsStore.js, ai*.js
frontend/           Vite + React 18
  build/autoLabels.js   Babel plugin: wraps every UI string so the text editor can change it
  src/App.jsx           routing (/hub, /is-axislari, /is-axislari/<id>, /normativ-senedler, ...)
  src/components/       see map below
  src/lib/motion.js     archive / restore / delete animations (WAAPI ghosts)
  src/labels/           LabelsContext + AutoLabel (text editor "Mətn redaktoru")
tools/make-update.mjs   builds the update zip
api/                    Vercel entry
data/                   local mirror of Mongo (never packaged, never edited by hand)
```

Data files and their meaning: `DATA-LAYOUT.md`. Nothing is ever hard-deleted (archive, then a kept
"deleted" list).

### Storage (`backend/services/store.js`)
`getFile(path)`, `putFile(path, value)`, `listJson(prefix)`. Paths are relative to the repo root and
must start with `${process.env.DATA_PATH || 'data'}/`. Mongo is the source of truth; the server also
mirrors to `data/` and keeps working from disk if Mongo is down.

### Roles (`backend/services/accounts.js`)
- `developer` (the owner): signed as admin with `dev: true` in the JWT. Sees everything, plus
  developer-only parts: update center (version badge), Hesablar (accounts), Fəaliyyət (activity).
- `admin`: edits everything, no developer parts.
- `viewer` = **İstifadəçi**: read only, no AI, no edit; `access` = which sections and which hesabat
  pages the developer allowed (`SECTIONS`, `cleanAccess`, `accessOf`). Guards: `section(kind)` in app.js.
- `editor_2` = text editor only (Mətn redaktoru): can change UI words, nothing else. `api/client.js`
  silently drops its content writes.
- Built-in `user`/`user123` exists but is disabled on his server; the developer re-enables it in Hesablar.

### Update system (own server)
- `node tools/make-update.mjs <version> "note 1" "note 2" ...` writes `updates/map-panel-<version>.zip`
  and `version.json`. The zip has backend/, frontend/ source, api/, root config and root `*.md`.
- The developer uploads it in the panel (version badge, top right) and presses Quraşdır. The server
  installs backend files once (runs `npm install` if package.json changed), builds the frontend into
  `frontend/versions/<v>/` and serves it under `/ui/<v>/` (cookie `mp_ui`).
- Everyone except the developer is moved to the newest UI automatically: a 10 s countdown with
  "İndi yenilə" / "Sonra"; "Sonra" applies it on the next open. Admins/users never see versions.
- Backups: `.updates/backups/`; the last 8 UI versions are kept.
- Vercel ignores the zip; it updates from GitHub.

## Feature map (where things live)

| Feature | Files |
|---|---|
| Home lists, folders, group ⋯ menu, hesabat export per folder / selection | `Home.jsx`, `groupHesabat.js`, `GroupExportDialog.jsx`, `MarqueeSelect.jsx` + `marquee.css` |
| Hesabat tables | `SheetsPage.jsx`, `sheetsExcel.js`, `hesabat.css` |
| Diagram page (top bar, autosave, undo, AI, presentation) | `Diagram.jsx`, `SaveStatus.jsx` (save icon + popover) |
| Diagram drawing (nodes, lanes, arrows, drag, resize, marquee, arrow line dragging, edge auto-scroll) | `DiagramCanvas.jsx` |
| Right-click / selection menu for node, lane, arrow (draggable by its title) | `SelectionMenu.jsx` |
| Side editor panel | `AdminPanel.jsx`, `EditorBar.jsx` |
| Live cursors, mirrored popups/dialogs, "diaqramı açıb" tags, live view recording | `PresenceLayer.jsx`, `backend/routes/presence.js` |
| Live view (watch someone's screen, TeamViewer-like, read only, rrweb 2.2.2) | `LiveWatch.jsx` |
| Screen time, logins/logouts, developer dashboard | `ActivityCenter.jsx`, `activity.css`, `backend/routes/activity.js` |
| Accounts + İstifadəçi access picker | `AccountsCenter.jsx`, `routes/users.js`, `access.js` |
| Updates UI, role badge | `UpdateCenter.jsx` |
| "GitHub-a göndər" (developer, own server: code + data to the repo, token in `.mp-secrets/`) | `services/githubPush.js`, `routes/system.js`, `GithubSection` in `UpdateCenter.jsx` |
| Animations | `lib/motion.js`, `feel/feel.js` |
| UI text editor | `build/autoLabels.js`, `labels/AutoLabel.jsx`, `routes/labels.js` |
| AI makes a Word proses sənədi (`create_word_doc` action): fills the company template with AI text + real İş axını pictures | `components/ai/aiWord.js`, `assets/word-template.docx`, `WORD_DOC` prompt in `backend/services/aiSchema.js`, `resolveWordTargets` / `sourcesForTargets` / `findSources` in `backend/services/aiLearn.js`, source lookup in `routes/ai.js`, `describeAction` in `aiActions.js`, run in `AiSidebar.jsx` `confirmActions` |

### Key mechanics worth knowing

- **Word proses sənədi (AI, since 1.6.0)**: the admin's shortcuts (the AI must NOT ask "hansı prosesdən başlayım?"):
  `<diaqram adı> prosesini düzəlt` (or just the diagram title) = one document for that diagram; `1.1 prosesini düzəlt` = one document
  for folder 1.1 (all its diagrams become its İş axınları); `1 qrupun prosesini düzəlt (1.1 … 1.5)` = every sub-folder as its OWN document.
  Flow: `routes/ai.js` calls `resolveWordTargets(message, context)` (folder numbers incl. ranges, diagram titles, "bu proses") and
  `sourcesForTargets` puts a SMALL text of each diagram (panels, numbered steps, labelled arrows) into the prompt as "SƏNƏD n"; the model
  answers with one `create_word_doc` action per document (spec in `WORD_DOC`). The browser (`aiWord.js`, JSZip, DOMParser) fills
  `assets/word-template.docx`: the 11 headings, cover, approval table, TOC, numbering, tables, headers (title/code/date, NUMPAGES field) and the
  landscape annex stay the template's own; only the text under the headings is replaced; each İş axını picture is drawn from the real diagram
  (`buildDiagramSvg`). One document downloads as .docx, several as one .zip. TOC page numbers are estimates (Word refreshes them: `updateFields`).
  Names/signatures are left blank on purpose; the code (`ALC-IMS-PRC-<UNIT>-1/1`) is only a suggestion. To change the look, change the template
  docx (keep the paragraph order; `aiWord.js` addresses the template blocks by their position), then re-test with LibreOffice → PDF.
  Not in the Yeniliklər tour (the owner did not want onboarding for this kind of thing).
- **Arrows**: `pathPoints(from,to,sSide,eSide,via,sOff,eOff)` draws start, a 12 px stub, then each
  `via` point (across first, then up/down), then the end stub. `edge.via` + `edge.viaFor` (box
  positions when the bends were made) are honoured only while both boxes stay put
  (`effectiveVia`); otherwise `stalePaths` reroutes. Dragging a line of a selected arrow (grips)
  saves `via`/`viaFor` through `onEdgeVia` in `Diagram.jsx`.
- **Hand-shaped arrows** have `viaHand: true` and no `viaFor`: the bends stay when boxes move, and
  `carryHandBends` in Diagram.jsx moves them with their lane. Router-made bends use `viaFor` instead.
- **Autosave**: `Diagram.jsx` saves instantly after each change since 1.5.13 (delay 0, `save({auto:true})`; the owner needs it live for people
  viewing together; `save()` queues while one is in flight), Ctrl+S saves at once. Saving is automatic. For reassurance only, `SaveStatus.jsx` is an outlined Lucide `Save` icon
  right before Undo/Redo (since 1.5.9): GREY by default, GREEN only while a change is waiting to be saved or being saved (a moment), grey again the moment it is saved; click opens
  the popover only ("Saxlanıldı", time of the last save), it never changes the color and saves nothing. It is NOT in the "Yeniliklər" tour (the owner does not want it there; `PAGES` is empty). Just the icon: no box/background around it, no toast, no text label, no extra note in the popover. A
  red "Saxlanmadı, yenidən cəhd et" chip appears if a save fails. A local draft in localStorage still protects against a lost connection.
- **Live sync of saved diagrams**: `PUT /api/processes/:id` calls `announceSaved` (presence.js);
  other open copies reload (header `X-MP-Cid` skips the sender). If they have unsaved changes a
  banner asks which version to keep.
- **Adding a box from the side panel (click)**: `onAddShape` places it at `addSpot()`: the last place the
  pointer rested on the canvas (pause or click, see `restRef`), else the middle of the visible area; never the
  lane end. The box goes to the nearest FREE spot (`findFreeSpot` in `nodeLayout.js`), else straight below (lane grows). Dragging a shape onto the canvas still drops it at the drop point.
- **Zoom**: one number for everything (`viewZoom` in `Diagram.jsx`; "Tam en" = `fitZoom`). The canvas
  uses CSS `zoom` and exposes `data-zoom`; never add a second transform scale.
- **Lanes**: `laneRepack.js` is the only repack. A hand-set height is `lane.minH`.
- **Presence marks on lists** are portaled INTO the row element (`Pinned`, `.pr-pin`) so they scroll
  natively; do not go back to fixed overlays for things that must follow scrolling content.
- **Presence**: SSE `/api/presence/stream`, POST `/api/presence` for cursor. On a diagram the
  position is in diagram units (mode `d`, uses the canvas `data-zoom`) so it matches at any zoom.
  Elsewhere it anchors to `data-sel` / `data-pr` / `tr[data-key]` elements and top-bar landmarks.
  `canSee` decides who sees whom (users never see admin/developer cursors; nobody sees the developer's).
- **Activity**: heartbeat each minute while the tab is visible and used in the last 5 min;
  stored per day per user in `data/activity/<date>__<user>.json`.

## "Yeniliklər" tour (WhatsNew.jsx): update it with every FEATURE release
After an update each admin/developer login sees a large window once, one page per NEW FEATURE
(never bug fixes; the owner was explicit). İstifadəçi (viewer) and editor_2 accounts never get it. When you add features:
1. Render a picture of the real screen for each new feature with Playwright on the test copy
   (viewport 1500x900, deviceScaleFactor 2), crop to a 5:3 area and resize to exactly 1200x720 JPEG
   (PIL, quality ~84). Never use the owner's own screenshots. Save in `frontend/src/assets/whatsnew/`.
2. Replace `PAGES` in `WhatsNew.jsx` with the new features (title + short Azerbaijani text, `who`:
   'all' / 'admin' / function(role)), and change `TOUR_ID` (e.g. 'v1.6') so everyone sees it once.

## Testing (do this, he expects it)

Never run against his data. Make a copy and a local data folder:
```bash
cp -r <project> /tmp/test-app && cd /tmp/test-app
npm install && (cd frontend && npm install && npx vite build)
# local data only: no MONGODB_URI in the environment
MP_NO_SUPERVISOR=1 PORT=5055 SERVE_FRONTEND=1 node backend/server.js
```
Create test accounts (admin, viewer, editor_2) in Hesablar as the developer, then drive it with
Playwright (`require('playwright')`, `chromium.launch()`), using two browser contexts to check live
features. Look at screenshots before saying something works.

## Making a package (every change ends with this)

```bash
# 1) copy the source without junk
mkdir -p /tmp/pkg && tar cf - --exclude=node_modules --exclude=./data --exclude=frontend/versions \
  --exclude=dist --exclude=.git --exclude='.env*' --exclude=./updates . | (cd /tmp/pkg && tar xf -)
# 2) make sure the frontend builds
(cd /tmp/pkg/frontend && npm install && npx vite build --outDir /tmp/pkgcheck)
# 3) bump the patch version (see CHANGELOG.md for the last one) and write Azerbaijani notes
cd /tmp/pkg && node tools/make-update.mjs 1.4.11 "Yenilik 1" "Yenilik 2"
# -> updates/map-panel-1.4.11.zip
```

## After every change
1. Add the new version with its notes at the top of `CHANGELOG.md` (Azerbaijani notes + a short
   English line on what changed technically and in which files).
2. If you added a feature area or a new mechanism, add it to the feature map above.
3. Package, test, send the zip with the "public update / developer update" line.

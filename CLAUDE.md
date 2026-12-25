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
- Never put `data/`, `ai-brain/`, `.env*`, `node_modules`, `frontend/dist`, `frontend/versions` in a package.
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
- A newly built UI is a TEST version (`draft: true` in its ui-version.json): only the developer gets it.
  The update window's "Test rejimində" card: "Yayımla" (`POST /update/publish`) makes it public,
  "Ləğv et" (`POST /update/cancel`) rolls the newest install back (server files too) and removes it.
  Backend code is live for everyone as soon as it is installed; only the screens wait.
- Everyone except the developer is moved to the newest PUBLISHED UI automatically: a 60 s countdown with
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
| Çap et (print window) picture, drawn like the editor, slightly larger text and lighter arrows, opened straight in the browser print dialog via a hidden iframe (owner, final: NO about:blank page), panel toggle "Səhifə": Bütöv (one sheet) / Səhifələrə böl (A4 pages, lane titles only on the first) (owner: ONLY for Çap et; Word / PDF files / AI keep `buildDiagramSvg`) | `printDiagramSvg.js` (`buildPrintSvg`, `buildPrintPages`), used by `exportDiagramToPdf` / `exportDiagramsToPdf` in `diagramExport.js` |
| Self-check after a new version (developer only, read-only; runs once per UI version, card + report; result shown next to the test version in the update window). Add a check when you add a feature: a bug like "printParts is not defined" must show up there | `frontend/src/selfcheck/` (checks.js, runner.js, SelfCheck.jsx), `GET/POST /api/system/selfcheck` |
| Cursor messages: hover a name (cursor pill or "bu səhifədədir" tag) → "Mesaj yaz"; shows next to the sender's pointer on the receiver's screen until closed; "Cavab yaz" replies (`replyTo`). Everyone may write to whom they can see | `PresenceLayer.jsx`, `routes/presence.js` (`POST /msg`) |
| Pinned comments (Figma-like): right click → "Şərh yaz" (own small menu; on list rows it is in the selection menu, on the diagram in edit mode in `CanvasAddMenu`). Pins live inside the element they are on, so they scroll with it and hide when it is hidden (closed folder, closed AI panel). A viewer sees ONLY threads that @name them (can reply, cannot start or solve). `@login` in the first text makes the comment private (writer + named only, enforced on the server by `sees()`); pins can be dragged by their writer / admins | `comments/`, `routes/comments.js` |
| App fonts by role, SHIPPED in `frontend/src/fonts/` (the developer's own SF files, his decision): "MP SF Text" (SF Pro Text, normal text), "MP SF Display" (h1/h2/home titles), "MP SF Rounded" (SF Compact Rounded Medium: numbers, `font-synthesis: none`). Shapes: installed SF Compact, else SF Pro Text. Print loads the same faces (`fontFaceCss()`) and its `FONT` lists must match `styles.css` | `fonts/fontFaces.js`, `styles.css`, `printDiagramSvg.js`, `diagramExport.js` |
| Developer preview of any kept interface (30 kept): bell → "Köhnə versiyaya bax" (`setMyUi(v, true)` → record `previewFrom`), `PreviewBar` "Qayıt"; escape hatch `?ui=reset` (server serves newest + new UI resets the record). Old interfaces have no PreviewBar: their bell "Yenilə" or ?ui=reset brings the developer back | `uiVersions.js`, `app.js`, `UpdateCenter.jsx` |
| Import (Diaqram yüklə): Visio all formats/JSON/Excel → diagrams; shared sheet model → resolve → classify → toDiagram; ALM-AI check via /api/ai/import-check returns a validated patch applied in the browser (undoable) | `frontend/src/import/*`, `backend/services/aiImport.js` |
| Server clock correction: global Date offset from browsers' X-Client-Time; activity repair for records written with the wrong clock | `backend/services/clock.js`, `activityRepair.js`, `ActivityCenter.jsx` ClockCheck |
| Hub stats (i): HubStats on Home/PdfList, SF Mono, portal to body | `components/hubStats/` |
| Shapes added in 1.8.25 (circle, offpage, database, documents, display, looplimit, annotation, extract, storage): layered 0..100 paths used by the canvas (`ShapeBg`), print and export; flat 64x40 tiles for the side panel, add menu and drop ghost. A new shape = SHAPES/SVG_SHAPES/SHAPE_LABEL/nodeDefaults in nodeStyle.js + an entry here + SVG_INSET + backend aiSchema/aiLearn/aiImport lists | `components/shapes/newShapes.js`, `shapes/ShapeTile.jsx` |
| All pop-up windows share `sidePanel/dialogs.css` (backdrop, card, head, close, fields, foot, buttons per family: pdf-modal, rd, confirm, imp, hs-modal, upd, sc, lw, ai-popup, modal-card); page title block `h2.home-title` (SF Pro Semibold 24/161%, pen on hover) | `components/sidePanel/dialogs.css` |
| Editor side panels (design "Yan panel: təklif"): `.sp-*` classes, sections with thin lines, 30 px controls, joined `.sp-seg` boxes. The right-click menus (SelectionMenu, CanvasAddMenu) use the same look via `menus.css` | `AdminPanel.jsx`, `components/sidePanel/sidePanel.css`, `sidePanel/menus.css` |
| Section pages' top bar (owner's design 17.12.2026): Geri + time/date, section switch in the middle (`onSwitchHub` = App `pickSection`; hides while the logo is docked, `DockLogo onDock`), search always open, Gemini (`AiButton withLabel`), open/close all; `.hb-comments` = where CommentsLayer docks | `components/hubBar/` |
| Arrow router: every arrow without its own bends is routed by `rerouteStale` (grid A*, obstacle map ported from X6 MIT, parallel tracks, end zones, JOIN cost, rip-up + pairwise clean-up with a time budget); `stalePaths` caches by geometry. Labels: `labelPoint` (longest flat stretch) | `components/ai/aiRoute.js`, `components/routing/obstacleMap.js`, `DiagramCanvas.jsx` |
| Import: the panel's own Visio export is recognised (`classify.js`: "Panel: X" lanes, "Panel adı: X" rails skipped); pages joined by lettered markers (same letter) or empty ones, only pages of one "(səhifə k / n)" title. Pages continued with empty off-page markers are joined (`continuedRuns`/`mergePages`, lanes by name, written numbers keep their ids via `autoIds`); `compactLanes` removes empty lane bands; `overlaps.js` after Gemini's patch; on create `chooseSides` (aiRoute.js) swaps arrow sides that force detours (NOT the full tidyEdges: it made loops) | `frontend/src/import/mergePages.js`, `overlaps.js`, Visio files now go in through the Gemini chat (`aiAttachments.processDiagramFile` -> `diagramfile`); the "Diaqram yüklə" button and `importDiagrams` were removed in 1.8.29 |
| Gemini diagram commands shared by every page: `create_diagram` (createDiagram.js), `move_diagram` / `rename_diagram` / `merge_diagrams` (diagramOps.js). Folders and diagrams may be NAMED: `folderMatch.js` (`folderNamedIn` for a folder named inside a message, `folderByName`, `itemByTitle` for long alike titles; diacritics folded, endings ignored, same-name folders = first). Errors go back to the model as "[Sistem qeydi: Xəta ...]" with close candidates | `components/ai/createDiagram.js`, `diagramOps.js`, `folderMatch.js`, Home/Diagram runAiActions |
| Multi-page PDF -> one diagram: `buildByPages` builds each page from its own image + text, checks it against a preview (missing step numbers listed), marks made-up ids `hideNum`, joins with `mergePages`. aiBuild must keep offpage / circle / empty pills textless or the join can't find the markers | `components/ai/pageBuild.js`, `aiBuild.js`, AiSidebar runTurn |
| Gemini edits on an open diagram: add_node takes `id`, `ref`, `after` (placed with findFreeSpot next to `after`, arrow added); arrows touching changed steps get `chooseSides` and lose stale bends (hand bends kept). After confirmed edits AiSidebar sends RESULT_PROMPT with a snapshot once (autoCheck on); messages about the drawing (LOOK_WORDS) get a snapshot automatically. Tone and understanding rules: `WORK_STYLE` in aiSchema.js | `Diagram.jsx`, `ai/AiSidebar.jsx`, `backend/services/aiSchema.js` |
| Admins never see ids: folders and diagrams are named by their list numbers (`groups[].no` "4", `processes[].no` "12.3"). `folderNumberIn` maps "4 qrupa" to the folder; the server shows `[nömrə N]` in the diagram list. Word documents start only when Word is named or a folder/process is asked to be prepared WITHOUT a document to build (`docInPlay`, `placeInto` in routes/ai.js) | `ai/folderMatch.js`, `ai/AiSidebar.jsx` withNamedFolder, `backend/routes/ai.js` |
| Updater: only one install / rollback at a time. `claim()` runs BEFORE any await (in-process flag + `.updates/lock.json` across processes); every frontend build uses its own `versions-next/<version>-<stamp>` dir. Never check `running` after an await | `backend/services/updater.js`, `UpdateCenter.jsx` |
| Layout of built maps (1.9.5): `elkLayout` = ELK layered (vendored elkjs 0.12.2) for flow columns + rules learned from the team's hand-made maps (`columnGroups`: same-lane stacks of max 3, hand-off down in the same column, up -> next column, no stack into decision / end pill / from a merge, decision dead-end branch under / over it, detours one row under) + `avoidRoute` (vendored libavoid-js wasm) for arrows (s/e/so/eo/offFor). `tidyDiagram` / `laidOutForAction` are async; old `layoutLanes`+`chooseSides` is only the fallback | `components/ai/elkLayout.js`, `components/ai/avoidRoute.js`, `components/ai/tidyLayout.js`, `vendor/elk`, `vendor/libavoid` |
| Archive is invisible to Gemini (1.9.6): no context.archived, findDuplicates / title lookup on live list only, aiLearn `liveDiagramIds()` gates examples / sources / read_diagram, aiBrain drops non-live records. Keep it this way: an archived diagram must never be read, copied or offered by Gemini | `components/Home.jsx`, `components/ai/AiSidebar.jsx`, `components/ai/aiActions.js`, `backend/services/aiLearn.js`, `backend/services/aiBrain.js`, `backend/services/aiSchema.js` |
| Voice chat (1.9.9): Gemini hears (GEMINI_API_KEY, audio inlineData), ElevenLabs speaks (eleven_v3; key from the developer page, .mp-secrets/elevenlabs.json, 1.9.10, or ELEVENLABS_API_KEY in .env). Loop: greeting -> listen (VAD) -> /voice/hear -> send(text) -> wait reply -> /voice/speak; confirm window answered by "bəli"/"xeyr". UI: four dots (design B the user chose), covers the chat column | `backend/services/aiVoice.js`, `components/ai/voice/` (micListener.js, VoiceMode.jsx, voice.css), `AiSidebar.jsx` |
| HTTPS (1.9.11): microphone needs a secure page, so the server also listens on HTTPS_PORT (default 4443) with a self-made certificate (.mp-secrets/tls/, or HTTPS_CERT/HTTPS_KEY). VoiceMode on http shows a link to the https address; developer page offers the .crt download | `backend/services/tlsCert.js`, `backend/app.js`, `routes/system.js` (GET /tls/cert), `components/ai/voice/VoiceMode.jsx`, `UpdateCenter.jsx` |
| Voice ring + "Hey Gemini" (1.9.12): teal ring (design the user picked: thick, no glow, no icon, no waves); "Hey Gemini" shows only the ring at top right (no card, no text, no buttons, no dimming; tap = stop/close), closes after 30 s silence or "bitdi"/"sağ ol"; earcons for listen/think/speak/end | `components/ai/voice/` (voiceRing.js, wakeWord.js, earcons.js, VoiceMode.jsx, micListener.js, voice.css), `AiSidebar.jsx` |
| Gemini reads everything (1.9.15): catalog of all sections in the prompt + read_data tool (pdfs/templates/jobs file text, hesabat, comments, search) with the user's rights; read-only for those sections. Retired Gemini models are skipped (voice + chat) | `backend/services/aiRead/` (index.js, sections.js, fileText.js, zipText.js), `routes/ai.js`, `aiSchema.js`, `aiVoice.js`, `aiProvider.js` |
| Hey Gemini v2 (1.9.16): English recogniser for the wake word only; the request is taken from an 8 s rolling sound buffer and written by Gemini (/voice/hear); Gemini button closes the ring | `components/ai/voice/wakeAudio.js`, `wakeWord.js`, `VoiceMode.jsx`, `AiSidebar.jsx` |
| Groq Whisper (1.9.19): developer page Groq key (.mp-secrets/groq.json) -> speech-to-text first via Groq whisper-large-v3 (az), Gemini backup; the same key is shared with the chat (GROQ_API_KEY) | `backend/services/aiVoice.js`, `aiProvider.js` (forgetCatalogue), `components/UpdateCenter.jsx`, `styles.css` |
| Gemini feature switches (1.9.20): developer page "Gemini funksiyaları" (design A): per feature İşləyir (off = hidden + refused by server) and Görünür (off = hidden, works in background); data/system/ai-features.json | `backend/services/aiFeatures.js`, `routes/ai.js`, `routes/system.js`, `components/aiFeatures/`, `ai/AiHost.jsx`, `ai/AiSidebar.jsx` |
| Undo across others' saves (1.9.20): a save from another tab/user is added as a history step (keepHistory) instead of resetting it; cap 500 | `components/Diagram.jsx` |
| Gemini file actions + section rights (1.9.21): file_add / move / rename / status / archive in pdfs, templates, jobs (ai/fileActions.js); per-section Oxuyur / Dəyişir switches (allowedActions, canRead); switch changes broadcast instantly | `backend/services/aiFeatures.js`, `routes/ai.js`, `services/aiRead/`, `components/ai/fileActions.js`, `components/aiFeatures/AiFeaturesSection.jsx`, `PresenceLayer.jsx` |
| Quick commands (1.9.24): simple open/panel commands understood in the browser with no Gemini call, typo/ending/Latin/English/Russian tolerant; word lists in quickWords.js (add spellings there); switch 'quick' | `components/ai/quick/quickWords.js`, `quick/quickCommands.js`, `ai/AiSidebar.jsx` (send → matchQuick → runQuick), `backend/services/aiFeatures.js` |
| Quick actions + screen commands (1.9.25): quickActions.js builds aiSchema steps from loose sentences (list/section/diagram/hesabat), quickUi.js drives dialogs/buttons/search/name-click, asks for what is missing; dev words in data/system/quick-words.json; debug localStorage mp-quick-debug | `components/ai/quick/`, `ai/AiSidebar.jsx` (quickRoute), `Home.jsx` (set_status, open_group), `ai/fileActions.js` (folder_*), `backend/services/quickWords.js` |
| Developer page "Sürətli əmrlər" (1.9.26, design A): dry-run test box, command catalog, word lists (built-in grey / developer green), own sentences; saved to data/system/quick-words.json | `components/quickCommands/`, `api/systemClient.js`, `components/UpdateCenter.jsx` |
| Quick library 1.9.27: 2100+ words (MORE block), instant answers (quickInfo.js: counts, time, greet), panel/screen/browser commands, hesabat row commands, voice barge-in (micListener.watchVoice); sample check via generator ~99% | `components/ai/quick/`, `ai/voice/micListener.js`, `ai/voice/VoiceMode.jsx` |
| Chained quick commands + folder-relative numbers + folder status (1.9.28): one sentence → several steps run in order; "4-cü iş axışı" = in the last / named folder | `ai/AiSidebar.jsx` (splitChain, planChain, runChain, quickMemo), `ai/quick/quickActions.js` |
| Quick commands window (1.9.29, design B): developer card opens a sidebar window (Sına, Əmr növləri, Sözlər, Öz cümlələrim, Cümlələr = numbered generated sentences checked live, Yoxlama = sampled %); generator in quickSentences.js | `components/quickCommands/` |
| Quick fixes 1.9.30: verb-strict statuses, "və"/year inside names, inside-mark ownership (Az after gen, En before number), strict status in counts, longest panel phrase | `ai/quick/quickActions.js`, `quickCommands.js`, `quickInfo.js`, `quickCommands/quickDryRun.js` |
| Hub design A + Light / Auto / Dark (1.9.31): theme on html[data-theme] (localStorage mp-theme, early script in index.html); build/darkCss.js gives every fixed light CSS colour a dark twin automatically; diagram area (.diagram-container/.diagram-canvas) keeps light vars; hub bar + tiles with counts; version badge for everyone | `theme/`, `build/darkCss.js`, `components/hubHeader/`, `components/hubTiles/`, `Logo.jsx`, `SectionsHub.jsx` |
| Dark mode 1.9.32: neutral gray palette A (theme-dark.css), darkCss twins via :where() + gray mapping of blue-grays + black shadows; diagram background white/black (CanvasToggle beside zoom, html[data-canvas], screen only); outline hub icons; avatar = cursor colour (userColor.js mirrors backend presence colorFor) | `theme/`, `build/darkCss.js`, `components/hubTiles/hubIcons.jsx`, `Diagram.jsx` (ZoomSlider dock), `AdminPanel.jsx` (zoom-group) |
| Comments jump (1.9.33): "N açıq şərh" → OpenList popup with search (1 comment = direct jump); jumpTo opens folders via window.__mpSel.reveal (Home, PdfList), scrolls the pin, 2 s glow in writer colour | `comments/jump/`, `comments/CommentsLayer.jsx`, `Home.jsx`, `pdfs/PdfList.jsx` |
| Presentation bar design A + animated hub icons (1.9.34): square-button bar (presentBar.css); hub tiles play the owner GIFs on hover (HubGif.jsx: still PNG, fresh blob URL per hover), white GIF background blended (multiply light, invert+screen dark) | `components/presentBar/`, `components/hubTiles/`, `assets/hubgif/` |
| Loader (1.9.36, 1.9.40 design I): one loading animation everywhere, a 3x3 square wave; `Loader2` from icons.jsx (and the switched lucide imports) is MpLoader; size="page" for page states; never use lucide Loader2 directly | `components/loader/`, `components/icons.jsx` |
| Developer test folders (1.9.43): group.devOnly (root only, set only by dev); server hides them + subfolders + items + linked hesabat rows from everyone else (guardSection in each section router, sheets.js filters, Gemini via askerContext / homeWithoutHidden); screen numbers T1, T2 after normal folders | `backend/services/devOnly.js`, `components/devTest/` |
| Viewer folder access (1.9.44): account.folders {kind: [groupIds]} (null = all); req.user.folders read live in auth.js; devOnly.js viewFor() combines test-folder hiding + chosen folders (+subfolders, parents as way-in, realNo); report rows via hiddenItemIdsFor | `backend/services/devOnly.js`, `backend/services/accounts.js`, `components/accounts/FolderPicker.jsx` |
| Visio export: `diagramsToVsdx(list, {split})` writes real Visio masters (`vsdxMasters.js`: Process, Decision, Data ... with formula geometry + connection points) and glued 1-D "Dynamic connector" arrows (`<Connects>`); `split` cuts long diagrams into pages like Çap et with lettered off-page references; arrows use `edgeGeometry(...).points` (same route as canvas / PDF). Gemini downloads go through the app's own menus: `export_folder` (Home) and `export_diagram` (Diagram / list); a download ask never starts the Word writer (`downloadAsk` in routes/ai.js) | `components/export/vsdxWriter.js`, `components/export/vsdxMasters.js`, `GroupExportDialog.jsx`, Paylaş panel (`ExportSection` in `AdminPanel.jsx`), Home / Diagram runAiActions |
| Live Gemini view ("Canlı"): AiSidebar streams raw model text to `liveBus`; `readLiveSpec` takes finished lanes / nodes / edges from the partial JSON; LiveStage shows them one per tick on a read-only DiagramCanvas with the shared presence cursor in Gemini blue. The confirm popup waits for 'shown'. Only diagram builds (create / generate / PDF pages) are live; edits on an open diagram are not yet | `components/ai/live/`, `ai/AiSidebar.jsx`, `ai/pageBuild.js` |
| G2 corners everywhere (Figma 60%, real math, every browser, NO CSS corner-shape): `g2Engine.js` paints each rounded element as an SVG `border-image` and turns the native background off via `--g2-bgp`; style rules are rewritten so colours also live in `--g2-bg`. Write plain `border-radius`. Exports use `g2Path` too. NEVER `border: ... !important` (resets the engine's border-image: no fill) and no `background ... !important` on rounded elements (square native background shows); pseudo-element rules are not rewritten |  `g2/g2Engine.js`, `g2/g2Math.js`, `g2/README.md` |
| Lifted drag in lists: no browser ghost; a solid copy follows the pointer and the origin shows a dashed gap. Reordering shows a line where the row lands (`drop-before` / `drop-after`); a frame only for dropping INTO a folder (`drag-nest`). Only the look; the drop logic is unchanged | `dnd/dragLift.js`, `Home.jsx`, `pdfs/PdfList.jsx` |
| Folder row look (all 4 sections): 30 px number square, 5 px corners, 30 px buttons, 10 px gaps, one (+) button with a Diaqram / Qovluq menu, download = FileDown icon, archive = `ArchiveDownIcon` | `Home.jsx`, `pdfs/PdfList.jsx`, end of `styles.css` |
| Presence "is really here": `here` = tab in front and mouse on the page, or a phone used in the last minute; "diaqramı açıb" / "bu diaqramdadır" / "telefondan baxır" only for `here` people | `PresenceLayer.jsx`, `routes/presence.js` |
| Live cursors (NO mirrored menus or dialogs since 1.7.0: the owner asked that nothing someone opens shows on another screen; the pointer hides while they are in one), "diaqramı açıb" tags, live view recording | `PresenceLayer.jsx`, `backend/routes/presence.js` |
| Live view (watch someone's screen, TeamViewer-like, read only, rrweb 2.2.2). Developer: instant + silent; everyone else asks first (İcazə ver / Rədd et) and is named on the watched screen, which has a "Dayandır" button (`POST /watch/stop`). No name under the live pointer. Keep it fast: `mousemoveCallback`, 25 ms flush, `catchUp()` in LiveWatch | `LiveWatch.jsx`, `PresenceLayer.jsx`, `routes/presence.js` |
| Screen time, logins/logouts, developer dashboard | `ActivityCenter.jsx`, `activity.css`, `backend/routes/activity.js` |
| Accounts + İstifadəçi access picker | `AccountsCenter.jsx`, `routes/users.js`, `access.js` |
| Updates UI, role badge | `UpdateCenter.jsx` |
| "GitHub-a göndər" (developer, own server: code + data to the repo, token in `.mp-secrets/`) | `services/githubPush.js`, `routes/system.js`, `GithubSection` in `UpdateCenter.jsx` |
| Animations | `lib/motion.js`, `feel/feel.js` |
| UI text editor | `build/autoLabels.js`, `labels/AutoLabel.jsx`, `routes/labels.js` |
| ALM-AI's own folder (ai-brain): 24/7 learning, ready Word sections, folder map, notes | `backend/services/aiBrain.js`, `onWrite`/`listChangedSince` in `store.js`, brain block in `LearnPanel` (`AiSidebar.jsx`) |
| Chevron next to the diagram name: jump to another İş axışı of the same folder | `components/DiagramSwitcher.jsx`, `Diagram.jsx` top-left, `App.jsx` (`onOpenProcess`, `key`) |
| AI makes a Word proses sənədi (`create_word_doc` action): fills the company template with AI text + real İş axını pictures | `backend/services/aiWordWriter.js` (5.x sections per diagram), `flowOf` in `aiLearn.js` (diagram reading), `components/ai/aiWord.js`, `assets/word-template.docx`, `WORD_DOC` prompt in `backend/services/aiSchema.js`, `resolveWordTargets` / `sourcesForTargets` / `findSources` in `backend/services/aiLearn.js`, source lookup in `routes/ai.js`, `describeAction` in `aiActions.js`, run in `AiSidebar.jsx` `confirmActions` |

### Key mechanics worth knowing

- **Word proses sənədi (AI, since 1.6.0, reworked in 1.6.6)**: the admin's shortcuts (the AI must NOT ask "hansı prosesdən başlayım?"):
  `<diaqram adı> prosesini düzəlt` (or just the title) = one document for that diagram; `1.1 prosesini düzəlt` = one document with ALL
  diagrams of 1.1 and its sub-folders; `1 qrupun prosesini düzəlt (1.1 … 1.5)` or `1.1-1.5 ...` = ONE document for the whole group; only
  "ayrı-ayrı" / "hər biri ayrı" splits it per folder (the owner wants one group = one document).
  Articles 1-3 (since 1.6.9): `writeFrame` rewrites 1.1, 1.2, 2.1 and 3.1 ... from ALL diagrams of the document, each item 10 sentences
  ("5\n5", `shapeItem`); the template's fixed lines (2.3, 2.4, İRİD / İdarə Heyəti / qüvvəyə minmə) and the lists stay as they are.
  Progress (since 1.6.10): the chat shows `AiProgress` (steps, bar, one chip per İş axını with its Home number) from the status
  events `read` / `phase` / `write` / `written`; the owner wants to SEE the work as a visual, not as text. Diagrams are always named
  by their Home number ("2.1 ..."), never "#id" (context `processes[].no`, `numberOf` in routes/ai.js). Every model call made for a
  document has a time limit (`askOne(..., { timeoutMs })`); articles 1-3 are two parallel calls; the brain pre-writes them per folder.
  A folder said by NAME ("Biznes departamenti prosesini düzəlt") is the same as its number (since 1.6.8). If the model still splits one
  target into several create_word_doc actions, `routes/ai.js` merges them back into one (since 1.6.8).
  Flow: `routes/ai.js` → `resolveWordTargets` (aiLearn.js) → `sourcesForTargets` reads every diagram with `flowOf` (flow order, every arrow
  incl. unlabeled ones, lane hand-offs, Bəli/Xeyr, dashed links, real loops, box info). The main model writes the document frame
  (title, code, purpose, scope, responsibility, terms, inputs/outputs, records, monitoring) and leaves `sections`/`steps` empty.
  The server then pins `processIds` to the folder's real diagram list and `aiWordWriter.fillWordSections` writes 5.4, 5.5 … itself:
  one model call per diagram (with a short map of the whole group), each section = 2 clauses, each clause = 10 sentences stored as
  "5 sentences\n5 sentences" (the owner's rule: 5.5.1 = 5 + new paragraph + 5, 5.5.2 the same). Under 18 sentences → one retry; model
  failure → `fallbackSection` from the diagram (never fail the whole document; ChatGPT's strict 422 check in 1.6.1-1.6.5 broke it).
  The browser (`aiWord.js`, JSZip, DOMParser) fills `assets/word-template.docx`: the 11 headings, cover, approval table, TOC, numbering,
  tables, headers (title/code/date, NUMPAGES field) and landscape annex stay the template's own; the 2nd part of a clause is an unnumbered
  copy of the clause paragraph; steps rows point to "5.N.k-ci yarımbənd"; each İş axını picture is drawn from the real diagram
  (`buildDiagramSvg`). One document downloads as .docx, several as one .zip. TOC page numbers are estimates (Word refreshes them).
  Names/signatures are left blank on purpose; the code (`ALC-IMS-PRC-<UNIT>-1/1`) is only a suggestion. To change the look, change the
  template docx (keep the paragraph order; `aiWord.js` addresses the template blocks by their position), then re-test with LibreOffice → PDF.
  Test without a real key: point the groq URL of a TEST COPY's aiProvider.js at a small local OpenAI-compatible stub (see CHANGELOG 1.6.6).
  Not in the Yeniliklər tour (the owner did not want onboarding for this kind of thing).
- **ALM-AI brain (since 1.6.7, own server only)**: `services/aiBrain.js` keeps `<project>/ai-brain/` (no size limit, the owner
  wants it to grow): every diagram re-read on save (`store.onWrite`) or within 45 s for changes from elsewhere (`listChangedSince`),
  the folder map with Home numbers (`folders.md`), each diagram's reading + Word section written ahead of time + AI notes
  (`diagrams/`), chat notes (`notes/`, from the `memo` response field). Word requests use a ready section when its `hash` matches
  (`diagramHash`, positions ignored) and store live-written ones back. Env: `AI_BRAIN_DIR`, `AI_BRAIN_PREWRITE=0`,
  `AI_BRAIN_QUIET_MIN`, `AI_BRAIN_GAP_SEC`, `AI_BRAIN_DAILY`. Status in "Öyrəndikləri" (`/api/ai/learn` → `brain`). On Vercel it is off
  and everything works as before. Deleting the folder is safe: it reads and writes everything again.
- **Arrows**: `pathPoints(from,to,sSide,eSide,via,sOff,eOff)` draws start, a 12 px stub, then each
  `via` point (across first, then up/down), then the end stub. `edge.via` + `edge.viaFor` (box
  positions when the bends were made) are honoured only while both boxes stay put
  (`effectiveVia`); otherwise `stalePaths` reroutes. Since 1.8.25 `stalePaths` routes EVERY arrow
  without effective bends (not only stale ones), all together, so they avoid boxes and each other;
  the old `pathPoints` + `avoidObstacles` route is only the fallback when the grid search fails. Dragging a line of a selected arrow (grips)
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

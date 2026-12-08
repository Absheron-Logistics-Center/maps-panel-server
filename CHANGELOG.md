## 1.6.5 (2026-12-03)

- Corrected update package manifest version so the updater detects this release as newer than 1.6.2.
- Workflow explanation validation and automatic diagram reading changes are included in this release.

## 1.6.2 (2026-12-03)
- Word proses sənədində hər bölmənin mətn keyfiyyəti artıq yoxlanılır: dəqiq 2 ayrı abzas və hər abzasda dəqiq 5 tam cümlə tələb olunur.
- Bir cümləlik, natamam və ya siyahı formasında olan bölmələr öz-özünə qəbul edilmir; AI-yə konkret xəta bildirilərək tam məzmunu yenidən yaratmaq tapşırılır.
- İki abzasın məzmunu diaqramdakı real başlanğıc şərtləri, addımlar, icraçılar, yoxlamalar, qərar budaqları və nəticələrdən qurulmalıdır. Mənbədə olmayan faktlar əlavə edilə bilməz.

Tech: `aiSchema.js` now validates every `create_word_doc` action regardless of active UI view and returns section-specific retry errors for paragraph count, sentence count, paragraph length, and clause type. `WORD_DOC` prompt/schema now consistently requires exactly two string paragraphs per section.

# Map-Panel: dəyişikliklər jurnalı (changelog)

Newest first. Each entry: the release notes shown in the panel (Azerbaijani), then a short
technical line in English for whoever works on the code next. Every update zip contains the
whole current code, so installing the newest zip is always enough.

## 1.6.0 (2026-12-01)
- AI indi şirkətin Word şablonu ilə proses sənədi (.docx) hazırlayır: loqo, titul səhifəsi, təsdiq cədvəli, mündəricat, nömrələnmiş maddələr, cədvəllər, başlıq (ad, kod, tarix, səhifə sayı) və iş axını səhifələri şablondakı kimi qalır; mətn İş axınlarının real məlumatından (panellər, addımlar, qərarlar) yazılır, iş axını şəkilləri isə real diaqramlardan çəkilir
- Qısa yollar (AI-ya təkrar izah etmək lazım deyil): "<diaqramın adı> prosesini düzəlt", "1.1 prosesini düzəlt" (qovluğun bütün diaqramları o sənədin iş axınları olur), "1 qrupun prosesini düzəlt" (1.1, 1.2 ... hər alt qovluq AYRI sənəd). Bir sənəd .docx, bir neçəsi tək .zip kimi yüklənir
- Mündəricatın səhifə nömrələri təxmini yazılır, Word açanda yeniləməyi təklif edir (Bəli de)

Tech: `components/ai/aiWord.js` (new), `assets/word-template.docx` (the owner's template), `create_word_doc` action + `WORD_DOC` prompt, `resolveWordTargets` / `sourcesForTargets` / `findSources` (`aiLearn.js`),
`routes/ai.js` fetches the sources for shortcut/Word messages, `describeAction`, `AiSidebar.confirmActions` runs Word actions in the browser (dynamic import).

## 1.5.13 (2026-11-28)
- Avtomatik saxlama indi ani gedir (əvvəl son dəyişiklikdən 1,2 saniyə sonra idi). Eyni diaqrama birlikdə baxanlar dəyişikliyi gecikmədən, canlı görür

Tech: `Diagram.jsx` autosave effect delay 1200 ms -> 0 ms (5000 ms after an error is unchanged). `save()` already queues: edits made while a save
is in flight bump `saveTick` and the latest snapshot is sent right after, so instant saving cannot race or flood. The receiving side
(`mp-saved` event) has no delay.

## 1.5.12 (2026-11-28)
- Saxlama işarəsi indi susmaya görə boz durur (heç nə etməyəndə və üzərinə basanda da boz qalır). Yalnız dəyişiklik edəndə yaşıl olur və saxlanan kimi dərhal yenidən boz olur. Basmaq heç nə saxlamır, yalnız kiçik pəncərəni açır

Tech: `SaveStatus.jsx`: `active = saving || dirty` drives green, otherwise grey (grey again the moment the save lands); the 1.5.11 click flash is removed.

## 1.5.11 (2026-11-28)
- Saxlama işarəsinə basanda bir anlıq boz olur, sonra yenidən yaşıl olur (həmişə yaşıl donub qalmış kimi görünmür). Yenə heç nə saxlamır, saxlama avtomatikdir
- "Yeniliklər" pəncərəsindən saxlama işarəsi səhifəsi çıxarıldı (onboarding istəmirsiniz)

Tech: `SaveStatus.jsx`: click sets a 1.1 s `flash` that shows the grey/"Saxlanılır..." look, then back to green; still no real save.
`WhatsNew.jsx`: `PAGES = []` (the window never opens without pages), picture `savestatus.jpg` deleted.

## 1.5.10 (2026-11-28)
- Saxlama işarəsinin ətrafında artıq kvadrat qutu yoxdur, yalnız işarənin özü görünür (boz, saxlanılan kimi yaşıl)
- Açılan kiçik pəncərədən "Dəyişikliklər avtomatik saxlanılır, heç nə etmək lazım deyil" yazısı çıxarıldı: yalnız "Saxlanıldı" və son saxlanma vaxtı qalır

- Saxlama işarəsinə basmaq heç nəyi saxlamır, yalnız kiçik pəncərəni açır (saxlama tam avtomatikdir, işarə yalnız göstəricidir)

Tech: `.save-btn` has no background, border or radius now; `.save-pop-note` and its label removed from `SaveStatus.jsx`. The 1.5.9 click-to-save call (`onSave`) is removed: the icon is an indicator only.

## 1.5.9 (2026-11-28)
- Saxlama işarəsi indi Lucide "Save" (disket) işarəsidir, konturludur və Geri al düyməsinin əvvəlindədir. Saxlama özü avtomatikdir, işarə yalnız arxayınlıq üçündür: dəyişiklik edəndə boz, saxlanılan kimi yaşıl olur. Üzərinə basanda kiçik pəncərə açılır: "Saxlanıldı", son saxlanma vaxtı və "Dəyişikliklər avtomatik saxlanılır" qeydi
- Proseslər panelindən əlavə olunan qutu heç vaxt başqa qutunun üstünə düşmür: siçanın yanında ən yaxın boş yerə qoyulur, yer yoxdursa həmin yerin altına (panel hündürlüyü böyüyür)

Tech: `SaveStatus.jsx` rebuilt: Lucide `Save` outline button (`.save-btn`, `.save-wrap`, `.save-pop`), rendered right before the
undo/redo group in `Diagram.jsx`; grey while `saving || dirty`, green when saved; click toggles a popover (closes on outside
click / Esc) and, if a change is waiting, calls `save()` right away. Replaces the 1.5.8 circle. `nodeLayout.js`: new
`findFreeSpot()` (nearest free spot in the lane with the CLEAR gap, else straight down so the lane grows); `createNode(..., nearFree)`
uses it for click-to-add only (`onAddShape`). `resolveNodePlacement` alone could stack boxes on one spot in a tight lane
(push up, clamp to lane top, repeat). `WhatsNew.jsx`: page text + picture replaced, `TOUR_ID` = 'v1.7'.

## 1.5.8 (2026-11-28)
- Proseslər panelindən forma seçəndə qutu artıq diaqramın sonuna düşmür: siçanınızın dayandığı yerə, yoxdursa ekranda gördüyünüz hissənin ortasına əlavə olunur (zoom edib baxdığınız yerə)
- Redaktədə yuxarıda kiçik dairə: dəyişiklik edəndə boz, saxlanılan kimi yaşıl olur və içində işarə görünür (üzərinə gətirsəniz "Saxlanıldı · 10 san əvvəl" yazılır)
- 1.4.0-1.5.7-dəki hər şey də bu paketdədir

Tech: `Diagram.jsx`: `onAddShape` now uses `addSpot()` (last pointer REST position on the canvas, tracked in
`restRef` by a pause or click only, dropped on mouseleave so the trip to the side panel does not count; falls back
to the middle of the visible scroller) and calls `createNode(shape, style, laneId, x, y)` like a drop does.
`SaveStatus.jsx` (new) + `.save-dot` styles: a circle with a checkmark only, no text, grey while saving/unsaved,
green when saved, hover title with relative time (refreshed every 5 s; the owner wants no toast and no text label), fed by `saving`, `dirty`, `saveError`, new `savedAt`
state. `WhatsNew.jsx`: one new page, `TOUR_ID` = 'v1.6', picture `assets/whatsnew/savestatus.jpg`.

## 1.5.7 (2026-11-27)
- GitHub bölməsində nümunə repo artıq sizin repodur: Absheron-Logistics-Center/maps-panel-server
- 1.4.0-1.5.6-dakı hər şey də bu paketdədir

Tech: placeholder in `GithubSection` (`UpdateCenter.jsx`) and the repo-format error in `githubPush.js`.

## 1.5.6 (2026-11-26)
- Developer üçün "GitHub-a göndər" düyməsi (Sistem yeniləməsi pəncərəsində): serverdəki hər şey, kod və data, GitHub reposuna bir commit kimi göndərilir; yalnız dəyişən fayllar gedir
- İlk dəfə repo, branch və GitHub tokeni yazılır; token yalnız serverdə saxlanılır, GitHub-a və brauzerə getmir
- Göndərmənin gedişi, son göndərmənin vaxtı və commit linki görünür
- Yeniliklər pəncərəsi yalnız admin və developerə açılır; istifadəçi (baxış) və mətn redaktoru hesabları onu görmür
- 1.4.0-1.5.5-dəki hər şey də bu paketdədir

Tech: `backend/services/githubPush.js` (new): GitHub Git Data API (no git binary): compares local blob
hashes with the branch tree, uploads changed files, one commit, fast-forward ref (retries once).
Skips node_modules, .env*, .updates, updates, frontend/dist*, frontend/versions*, .mp-secrets, >50 MB.
Never deletes files on GitHub. Token in `.mp-secrets/github.json` (gitignored, not packaged) or
env GITHUB_TOKEN/GITHUB_REPO/GITHUB_BRANCH. Routes in `routes/system.js` (`/github`, `/github/config`,
`/github/push`), UI `GithubSection` in `UpdateCenter.jsx`. Refuses on Vercel.
`WhatsNew.jsx` `shouldShowWhatsNew` requires role 'admin'; every page `who: 'admin'`.

## 1.5.5 (2026-11-26)
- Yeniləmədən sonra hər kəsə bir dəfə "Yeniliklər" pəncərəsi açılır: hər yeni funksiya bir səhifədə, ekranın şəkli və qısa izahı ilə; Növbəti / Geri, oxlar, Keç
- Hər kəs yalnız özünə aid olanları görür: istifadəçi baxış funksiyalarını, admin redaktə funksiyalarını da
- 1.4.0-1.5.4-dəki hər şey də bu paketdədir

Tech: `WhatsNew.jsx` (new) + styles (`.wn-*`), mounted in `App.jsx` after the welcome splash.
Pictures in `frontend/src/assets/whatsnew/*.jpg` (1200x720, rendered from the app with Playwright).
Seen state: localStorage `mp-whatsnew:<username>` = `TOUR_ID` ('v1.5').

## 1.5.4 (2026-11-26)
- ALM-AI paneli ayrı pəncərə ola bilir: yuxarıdakı pəncərə düyməsinə basın, sonra başlığından tutub istədiyiniz yerə aparın, kənarlarından və künclərindən ölçüsünü dəyişin
- Pəncərəni ekranın soluna və ya yuxarısına çəksəniz tam ekran olur (buraxmazdan əvvəl harada açılacağı görünür), sağına çəksəniz yenidən yana bərkiyir; başlığa iki dəfə basmaq da tam ekran edir
- Tam ekran, pəncərə və yana bərkitmək üçün başlıqda ayrıca düymələr var; pəncərənin yeri və ölçüsü yadda qalır
- 1.4.0-1.5.3-dəki hər şey də bu paketdədir

Tech: `AiSidebar.jsx` `mode` ('dock' | 'float' | 'max') replaces `expanded`, `geom` saved in
localStorage `alm-ai-window`; header drag (`startWindowMove`, edge snap preview `.aip-snap`), resize grips
in a separate fixed `.aip-win-frame` (the window's rounded corners clipped them). Styles in `ai.css`.

## 1.5.3 (2026-11-26)
- Əl ilə formalaşdırdığınız ox (xəttini sürüşdürdüyünüz) qutunu tərpədəndə öz formasını saxlayır; yalnız ucları qutunun ardınca gedir
- Paneller yer dəyişəndə (yuxarıdakı panel böyüyəndə və s.) oxun əl ilə qoyulmuş dönüşləri də öz paneli ilə birlikdə yerini dəyişir
- Oxun ucunu başqa qutuya aparanda köhnə əl dönüşləri silinir, ox təmiz yolla çəkilir
- Redaktədə diaqramın boş yerinə sağ klik: kiçik menyu açılır, sərhədi (Tam, Xətt, Kəsik) və formanı seçin, qutu klik etdiyiniz yerə əlavə olunur
- Seçilmiş qutunun çərçivəsi bütün formalarda eynidir: düz künclü, qutunun kənarı boyunca, künc kvadratları və yan dairələrdən keçir
- 1.4.0-1.5.2-dəki hər şey də bu paketdədir

Tech: segment drag saves `via` + `viaHand: true` without `viaFor` (`onEdgeVia` in Diagram.jsx), so
`effectiveVia`/`stalePaths` keep it. `carryHandBends(prev, next)` in `updateProcess`/`updateProcessLive`
shifts hand bends by their lane's y shift. `onEdgeReconnect` drops hand bends.
`CanvasAddMenu.jsx` (new): right click on empty canvas in edit mode -> `onCanvasDropShape` at the click.
Edit-mode selection frame `.sel-frame` (square, on the box edge) for all shapes; old ring/::after off.

## 1.5.2 (2026-11-26)
- Qutunun yan nöqtəsini tutanda, həmin tərəfdə ox varsa, yeni ox yaranmır, mövcud oxun ucu başqa yerə aparılır; yeni ox üçün Shift + sürükləyin
- Oxlar qutunun içinə girmir: qutu yazıya görə hündür çəkiləndə ox onun əsl kənarında bitir
- Oxun xəttindəki tutacaq 'Bəli', 'Xeyr' kimi yazıların üstünə düşmür, xətt boyunca kənara keçir
- Qutunun məlumatını açanda ondan əvvəlki və sonrakı addımlar yalnız solur (bulanmır), qalanları solur və bulanır
- Kiçik zoomda yana sürüşdürəndə panel adlarının arxasından və solundan qutular, oxlar görünmür
- 1.4.0-1.5.1-dəki hər şey də bu paketdədir

Tech: `onHandleMouseDown` reconnects an existing edge on that side (Shift = new edge). `drawnH` (measured
node heights, `data-nid`) feeds `edgeProcess` to `Edges`. Grip placement avoids the label box.
`focusNeighbors` + `.focus-neighbor`. `.rail-layer` solid background + `::before` cover to the left.

## 1.5.1 (2026-11-26)
- Qutuya basıb saxlayanda oxlar artıq başqa yola tullanmır; yalnız siz qutunu həqiqətən sürüşdürəndə onun öz oxları dəyişir
- Oxun ucundan əvvəlki dönüş indi ox başından xeyli aralıdır (yer olduqca), həm avtomatik, həm saxlanmış yollu oxlarda
- Oxun xəttini sürüşdürəndə başqa bir hissəsi ilə düz xəttə gəlmək üzrə olanda yerinə oturur, ox düzəlir; bir az da çəksəniz buraxır
- Romb və digər formaların seçim çərçivəsi düzbucaqlıdır və künc kvadratları ilə yan dairələrindən keçir
- 1.4.0-1.5.0-dakı hər şey də bu paketdədir

Tech: `DiagramCanvas.jsx`: `moving` only after a real drag (`drag.moved`); during a drag the last
`stalePaths` result is kept for arrows not touching the moving boxes (`lastRerouted`, `movingIds`).
`END_STUB` 46; `pathPoints` pushes the last via's flat run out for top/bottom approaches. Segment drag
snaps within 7 px to the other corners of the same arrow (`lineUp`). Svg selection frame: inset -0.75px,
no radius, 1.5px border.

## 1.5.0 (2026-11-26)
- Qutuya basıb məlumatını açanda digər qutularla yanaşı oxlar da solur və bulanır (Təqdimatdakı kimi); yalnız həmin qutunun öz oxları aydın qalır
- Zoom artıq sıçramır: düymə, sürüşdürmə zolağı və Ctrl + təkər ilə böyüdüb-kiçildəndə ekran yerində qalır, Ctrl + təkər siçanın altındakı yeri saxlayır
- Tam en indi adi zoom kimi işləyir: zoom zolağı neçə faiz olduğunu göstərir, oradan böyüdüb-kiçiltmək olur
- Siyahıda 'diaqramı açıb' və 'qovluğun içində' işarələri sürətli sürüşdürəndə də sətrin üstündə qalır, geri qalmır
- Panel adına iki dəfə basanda adını dəyişmək üçün pəncərə açılır
- Panelin adının alt kənarından tutub çəkərək panelin hündürlüyünü əl ilə dəyişmək olur (içindəki qutulardan kiçik olmur)
- Seçilmiş qutu bütün formalarda eyni görünür: romb və digər formalar artıq tündləşmir
- Oxun ucundan əvvəlki dönüş ucdan bir az aralıdır, ox ucları yumşaq yuvarlaq künclüdür
- 1.4.0-1.4.10-dakı hər şey də bu paketdədir

Tech: `DiagramCanvas.jsx` `focusId` dims edges (`.edge-dim`), `.node.dimmed` blur fixed (was invalid CSS).
`Diagram.jsx` zoom: `zoomAround(next, at)` + `zoomAnchorRef` applied in a layout effect on `viewZoom`;
`fitZoom` replaces the old transform-scale wrapper (`.canvas-scale` no longer used). `PresenceLayer.jsx`
`Pinned` portals the highlight + tag into the row/folder element (`.pr-pin`), excluded from rrweb,
LiveWatch and feel.js; `.pr-scrolling` stops cursor glide while scrolling. Lanes: `onLaneRename`
(NameModal), `onLaneResize` (`lane.minH`), `laneRepack.js` honours `minH`; Diagram.jsx now uses the
shared `repackLanes`. `pathPoints`: end stub up to 26 px (`END_STUB`, `endStubLen`); rounded marker paths.
Selected svg shapes keep their fill (styles.css).

## 1.4.10 (2026-11-26)
- Diaqram özü yadda saxlanılır: dəyişiklikdən bir an sonra serverə gedir, "Yadda saxla" düyməsi və yazısı yoxdur; Ctrl+S dərhal saxlayır
- Saxlamaq alınmasa yuxarıda qırmızı "Saxlanmadı, yenidən cəhd et" çıxır və özü də yenidən cəhd edir
- Oxun xəttini və ya ucunu tutub çəkəndə oxun menyusu gizlənir, buraxanda geri gəlir
- Romb (Şərt) qutusunda nömrə yazının üstündədir, ikisi də rombun ortasında qalır, künclərə və oxlara dəymir
- Diaqramı yana sürüşdürəndə sol tərəfdəki panel adları artıq titrəmir və geri qalmır, sürüşmə daha axıcıdır
- Layihənin içində CLAUDE.md və CHANGELOG.md: layihənin necə qurulduğu, paketin necə hazırlandığı və bütün dəyişikliklər

Tech: `Diagram.jsx` autosave (`save({auto})`, `localEditRef`, `saveTick`, `saveError`), Ctrl+S;
save button and status label removed from the top bar. `DiagramCanvas.jsx` + `styles.css`:
body class `mp-arrow-dragging` hides `.sel-ctx-menu` while an arrow line/end is held.
Diamond: column layout, padding per node (20% h, 24% w) inline, `nodeMeasure.js` diamond case.
`.rail-layer` is now `position: sticky` (scroll handler removed); PresenceLayer scroll work
throttled to one per frame. `tools/make-update.mjs` now packs every root `*.md`.

## 1.4.9 (2026-11-26)
- Kimsə diaqramı yadda saxlayanda həmin diaqramı açıq saxlayan digər admin və developerlərin ekranı dərhal yenilənir; onların öz yadda saxlanmamış dəyişikliyi varsa, heç nə silinmir, seçim üçün bildiriş çıxır
- Oxu, oxun xəttini, qutunu və ya seçim çərçivəsini ekranın kənarına çəkəndə səhifə o tərəfə yavaş-yavaş sürüşür
- Diaqramda başqalarının kursoru indi hər zoomda və hər ekran ölçüsündə eyni yerdə görünür
- Ox, qutu və panel menyusunu başlığından tutub istədiyiniz yerə çəkmək olur

Tech: `presence.js` `announceSaved` + SSE event `saved`, called from `PUT /api/processes/:id`;
`api/client.js` sends `X-MP-Cid`; `Diagram.jsx` `takeServerVersion` + banners. `DiagramCanvas.jsx`
`edgeAutoScroll` (shared, replays the pointer each tick). Cursor mode `d` (diagram units via
`data-zoom`) in `PresenceLayer.jsx` and presence.js. `SelectionMenu.jsx` draggable header.

## 1.4.8 (2026-11-26)
- Oxun xəttini sürüşdürmək: redaktədə oxu seçəndə hər düz xəttinin ortasında kiçik tutacaq çıxır; onu tutub aşağı-yuxarı və ya sağa-sola çəkin, xətt yerini dəyişir (məs. 11.1.1-dən 12-yə gedən oxu aşağı çəkib yer açmaq). Seçilmiş oxun xəttindən birbaşa tutub çəkmək də olur
- Canlı baxış: kiminsə adına (kursorun altında və ya 'diaqramı açıb' yazısına) basanda onun ekranı canlı açılır, TeamViewer kimi, yalnız baxmaq üçün: panellər, redaktə, yazı, sürüşdürmə hamısı görünür
- Ekranına baxılan adamın küncündə 'Ekranınız canlı göstərilir' yazısı çıxır
- Kimsə pəncərə açanda (Başlığı dəyiş, Yeni qrup və s.) həmin pəncərə və içinə yazdıqları digərlərinin ekranında da görünür
- Ad yazıları artıq qovluğun xəttinin üstünə düşmür

Tech: `DiagramCanvas.jsx` `Edges`: grips, `simplifyRoute`, `moveSegment`, `viaFromPoints`,
`viaSignatureOf`; `Diagram.jsx` `onEdgeVia`. `LiveWatch.jsx` (rrweb 2.2.2 Replayer, live mode);
recording in `PresenceLayer.jsx` only while watched; relay `/api/presence/watch` and `/rr`.

## 1.4.7 (2026-11-26)
- Ekran vaxtı sayılır: səhifə qabaqda olanda və son 5 dəqiqədə işlənəndə, dəqiqəbədəqiqə; girişlər və çıxışlar qeyd olunur
- Developer üçün yeni Fəaliyyət səhifəsi (əsas səhifənin yuxarısında): kim nə qədər işləyib, nə vaxt paneldə olub, hansı bölmələrdə, giriş və çıxış jurnalı; Bu gün, 7 gün, 30 gün

Tech: `routes/activity.js` (beat, logout, dev-only GET), `data/activity/<date>__<user>.json`;
`ActivityCenter.jsx`, `activity.css`; heartbeat in `App.jsx`.

## 1.4.6 (2026-11-26)
- Canlı kursor sətirlərin arasındakı boşluqda da düz yerdə görünür
- Kimsə status və ya qovluq menyusunu açanda o menyu digərlərinin ekranında da görünür, üstündə olduğu seçim işıqlanır
- Kimsə diaqramı açıbsa, siyahıda həmin diaqram (sizdə qovluq bağlıdırsa, qovluq) onun rəngində işıqlanır: 'diaqramı açıb'
- Kursor işarəsi quyruqsuz oldu
- Qovluğun və seçilənlərin hesabatı (Excel/Word): yalnız siyahıda görünən diaqramlar, ekrandakı sırada

## 1.4.5 (2026-11-26)
- Seçilən qovluq və sətirlər saytın öz rəngində görünür, sürüklə işarəsi yerində işarə (✓) çıxır; aşağıdakı panel yeniləndi
- Seçim panelində yeni düymə: Hesabat (Excel), seçilən bütün qovluq və diaqramların hesabatı bir Excel faylında
- Canlı kursor: kimsə sizdə bağlı olan qovluğun içindədirsə, həmin qovluq onun rəngində işıqlanır və adının yanında 'qovluğun içində' yazılır

## 1.4.4 (2026-11-25)
- Arxivə köçürəndə qovluq və ya sətir yüngülcə qalxır və cazibə ilə aşağı düşür; arxivə yumşaq sıçrayışla enir
- Bərpa et: element üzərək yuxarı qalxır və öz qovluğuna/cədvələ yumşaqca yerləşir
- Sil: element sakitcə yığılır, bulanır və buxar kimi yox olur
- Siyahı heç vaxt sıçramır: boşalan yer yumşaq bağlanır (İş axışları, Normativ sənədlər, Şablonlar, Vəzifə təlimatları və hesabatlar)

Tech: `src/lib/motion.js` (fall, floatUp, trash, dropIn, riseIn, collapse, expand, leave, expectArrival, flip).

## 1.4.3 (2026-11-25)
- Siyahıda siçanla seçmə qutusu artıq siçanın yerindədir: səhifə aşağı sürüşəndə də yalnız qutunun içindəkilər seçilir
- Mətn redaktoru indi bütün yazıları dəyişə bilir: qovluq menyusu, Yeni qrup pəncərəsi, hesabat səhifəsi, düymələr, pəncərələr və axtarış qutularının yazıları

Tech: Babel plugin `frontend/build/autoLabels.js` wraps all UI strings in `<__L>` / `__R()`.

## 1.4.2 (2026-11-25)
- Yeniləmələr artıq hamıda özü gəlir: admin və istifadəçi versiya görmür, zəng düyməsi yalnız developerdədir
- Yeni yeniləmə çıxanda 10 saniyəlik geri sayım: İndi yenilə və ya Sonra
- Sonra seçilsə, sayt növbəti dəfə açılanda artıq yenilənmiş olur

## 1.4.1 (2026-11-24)
- Bölmə kartları həmişə ortada, istifadəçi az bölmə görəndə də
- Adınız və rol nişanı bir sətirdə
- İstifadəçi admin və developer kursorlarını görmür; developer kursorunu heç kim görmür
- Canlı kursor fərqli ekran ölçülərində eyni yerə düşür: yuxarı panel (tarix, saat), bölmə kartları, qovluqlar və sətirlər

## 1.4.0 (2026-11-24)
- Adın altında versiya yerinə rol nişanı: Developer, Admin, İstifadəçi
- Yeni İstifadəçi rolu: developer hər hesab üçün hansı bölmələri və hansı hesabatları görəcəyini seçir (İş axışları, Normativ sənədlər, Şablonlar, Vəzifə təlimatları)
- İstifadəçi yalnız baxır: AI köməkçi, redaktə, arxiv və silmə ona açılmır
- Qovluğun ⋯ menyusunda: hesabatı Excel və ya Word olaraq yüklə, yalnız həmin qovluğun hesabatı

Tech: `accounts.js` SECTIONS/access, `section()` guards in `app.js`, `AccessPicker` in `AccountsCenter.jsx`.

## Before 1.4.0
Base app: Home lists with folders, diagrams editor, hesabat tables, Normativ/Şablon/Vəzifə files,
archive and kept-deleted lists, AI assistant, presentation mode, Mongo + local mirror storage,
the in-app updater with per-user UI versions (1.1.0+), live cursors. See `README.md`,
`DATA-LAYOUT.md`, `UPDATES.md`.

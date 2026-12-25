# Map-Panel: dəyişikliklər jurnalı (changelog)

Newest first. Each entry: the release notes shown in the panel (Azerbaijani), then a short
technical line in English for whoever works on the code next. Every update zip contains the
whole current code, so installing the newest zip is always enough.

## 2.3.2

- İş axışları əsas səhifəsindən yüklənən hesabat (seçilənlər → "Hesabat (Excel)" və qovluğun "Yüklə" menyusundakı Excel / Word) indi yalnız ekrandakı kartlardan qurulur: № kartdakı kimidir (1.1, 1.2 ...), ad, struktur (qovluq), iş axınının nömrəsi və status ekranda göründüyü kimi. "İş axışların hesabatı" cədvəlindən heç nə götürülmür; o cədvəl ayrıca qalır və fərqli ola bilər.
- Menyu izahları buna uyğun dəyişdi: "Bu qovluğun diaqramları, ekrandakı kimi".

Tech: groupHesabat.js loadScreenReport (rows from the diagrams only, numberOf = Home screenNumber = groupNumber.position); Excel/Word use 5 screen columns when data.screen; Home exportSelectedHesabat / exportGroupHesabat use it.

## 2.3.1

Canlı baxış (birinin ekranına baxmaq):
- Düymələr, nişanlar və rəng nümunələri artıq itmir: canlı baxışda bəzi elementlərin fonu şəffaf görünürdü (künc mühərrikinin rəng dəyişəni uşaq elementlərə keçirdi). İndi ekran onun ekranında olduğu kimidir.
- Animasiyalar işləyir: yan panelin açılması, menyular və keçidlər onun ekranındakı kimi oynayır (əvvəl hamısı söndürülmüşdü).
- Xətkeş canlı baxışda da görünür.
- Sürüşdürmə daha hamar: yer hər 16 ms-dən bir göndərilir (əvvəl 50 ms), dəyişikliklər də daha tez çatır.
- Onun siçanı ilk hərəkətə qədər görünmür (əvvəl şəklin sol yuxarı küncündə dururdu).

Düzəlişlər:
- Çək paneli açıq və diaqram sürüşdürülmüş olanda yuxarıdakı tablar (Başlıq və s.) basılmırdı: çəkmə qatı onların üstünə düşürdü. Bələdçi xətləri də eyni qaydada tabların altında qalır.

Tech: LiveWatch insertStyleRules @property --g2-bg/--g2-bgp inherits:false + CSS.registerProperty in the replay window (fullsnapshot-rebuilded), animation kill rule removed, UNSAFE_replayCanvas; PresenceLayer record sampling scroll/mousemoveCallback 16, recordCanvas with canvas: 8 + webp, flush 16 ms; components/liveWatch/liveWatch.css (pointer hidden until it has a position); .ink-layer z 24, .guide-layer z 23 (admin panel is 25).

## 2.3

Yeniliklər turu (adminlərə bir dəfə göstərilir, yeni şəkillərlə):
- Çək tabı, Xətkeş / bələdçi xətlər / tor, Rəng Seçimində 18 hazır mövzu, Oxlar tabında Avtomatik oxlar, Hizala tabı, diaqramda axtarış, Şərh tabı, yeni formalar.

Dəyişikliklər:
- Tor bütün kətanı tutur: diaqramın solunda, altında və panel adlarının arxasında da. Tor açıq olanda panellər arasındakı xətlər daha tünd çəkilir, aydın oxunur.
- Panel adlarının kənarı: solğun keçid götürüldü (formanın kənarı bulanmırdı). İndi yalnız panel adı kartları yüngül kölgə salır, aralarındakı boş yer təmiz qalır.
- Siçanla çəkilən seçim çərçivəsinin küncləri düzdür (diaqram redaktorunda və 4 bölmədə: İş axışları, Normativ sənədlər, Şablonlar, Vəzifə təlimatları).

Tech: WhatsNew TOUR_ID v2.3 + 8 pages (assets/whatsnew/v23-*.jpg); components/rulers/useGridBg.js (grid on .diagram-container with zoom-scaled size, origin at the canvas, rail-layer grid shifted by --g-off); railFade.css option B (shadow on .lane-rail only, ::after removed); components/selectBox/selectBox.css (radius 0 for .marquee-box and .home-marquee-box).

## 2.2.31

- Xətkeş açıq olanda diaqram xətkeşdən eyni məsafədə durur: soldan 16px, yuxarıdan 21px, xətkeş olmayanda pəncərə kənarından olduğu kimi.
- Xətkeş düyməsi digər üst düymələr kimi çərçivəli kvadrat oldu (zəng, Gemini düymələri ilə eyni).

Tech: rulers.css no longer shifts .rail-layer (sticky left already respects the container padding); Diagram.jsx ruler paddingTop +21 / 37; RulerButton uses hist-btn.

## 2.2.30

- Redaktə rejimində zəngin yanında yeni Xətkeş düyməsi: Xətkeş, Maqnit (yapışma), Tor və "Bələdçi xətləri sil".
- Xətkeş açılanda yuxarıda və solda ölçü xətləri görünür; seçilmiş qutunun yeri xətkeşdə işarələnir.
- Bələdçi xətləri: xətkeşdən dartıb çıxarın, yerini dəyişin, geri xətkeşə sürükləyəndə silinir. Xətlər diaqramla birlikdə saxlanır və geri al (Ctrl+Z) ilə işləyir.
- Maqnit açıqdırsa, sürüklənən qutu bələdçi xəttinə sol, orta və ya sağ kənarı ilə yapışır.
- Tor: kətanda 20px-lik yardımçı tor.
- Panel başlıqlarının sağında yumşaq, daha dar keçid (solğun kənar).
- "Ölçünü hamısına tətbiq et" düyməsinin üstündəki boşluq qaytarıldı.

Tech: components/rulers/ (rulerStore.js, RulerButton.jsx, Rulers.jsx, GuideLines.jsx, rulers.css), process.guides {v,h}, DiagramCanvas onGuides + guide snapping in the drag loop, components/railFade/railFade.css, applySize.css margin fix.

## 2.2.29

- Yeni "Çək" tabı (Hizala-dan sonra), Visio-dakı kimi diaqramın üstündə sərbəst çəkmək üçün. Yan paneldə: Qələm, Marker, Pozan, Seç; 8 qələm (dairəvi) və 8 marker rəngi, Rəng Seçimi-dəki kimi xanalarda və "Başqa rəng seç" ilə; 5 qalınlıq; Geri al və Hamısını sil; "Baxış rejimində göstər" və "Çapda və PDF-də göstər".
  Çəkilənlər ayrıca qatdadır, formaları dəyişmir və seçmir. Hər xətt bir geri al addımıdır (Ctrl+Z). Pozan toxunduğu xətti silir; Seç ilə xətti tutub sürüşdürmək və Delete ilə silmək olar. Panel bağlananda çəkmə dayanır, xətlər qalır.
- Tech: components/ink/ (inkStore, InkLayer, InkSection, inkSvg, ink.css); process.ink [{ id, tool, color, width, points }], inkShow, inkPrint; DiagramCanvas onInk; print / PDF / picture export draw the ink.

## 2.2.28

- Arxivə köçürmə təsdiqi yeni dizaynda (B), 4 bölmənin hamısında (İş axışları, Normativ sənədlər, Şablonlar, Vəzifə təlimatları): sətirdəki düymələr yerində qalır, arxiv düyməsinin altında kiçik pəncərə açılır: "Arxivə köçürülsün?", izah (Arxivdən bərpa etmək olar), Ləğv / Arxivə köçür. Kənara klik və ya Esc bağlayır.
- Tech: components/archiveConfirm/ (ArchiveConfirm.jsx, archiveConfirm.css) in Home and PdfList; the old inline .archive-confirm row is gone.

## 2.2.27

- Visio-dan idxal: hər ox sağdan çıxıb solda girirdi, panellər arasında Z formalı (iki dönüşlü) uzun xətlər bir-birini kəsirdi. İndi yolda başqa forma yoxdursa ox L formasında çəkilir: sağdan çıxıb növbəti formanın üstünə/altına girir (və ya altdan çıxıb soluna girir). Bir neçə ox formanın eyni tərəfindən çıxa bilər. Nümunə faylda 59 oxdan 27-si L oldu.
- Arxivə köçürəndə (bərpa, silmə və s. sonra da) bütün siyahı "Yüklənir..." ekranı ilə yenilənirdi. İndi yeniləmə arxa planda olur, səhifə yanıb-sönmür və yeri dəyişmir (İş axışları və digər bölmələr).
- Tech: import/elbows.js preferElbows() after repack in toDiagram; Home/PdfList load() shows the loader only the first time.

## 2.2.26

- Rəng Seçimi: 9 yeni hazır mövzu (Visio-dakı kimi iki rəngli dəstlər): Firuzəyi, Lacivərd, Qəhvəyi, Açıq mavi, Göy-yaşıl, Tünd yaşıl, İndiqo, Boz-firuzəyi, Sarı. Cəmi 18.
- Gemini: sual ("... dublikat varmı? Arxivdə olanları nəzərə alma") sürətli əmr kimi başa düşülüb "arxivə köçsün?" təklif edirdi. İndi sual və ya "etmə / alma / olmadan" olan mesaj heç vaxt dəyişiklik (sil, arxivlə, köçür, adını dəyiş, yarat, birləşdir) etmir; Gemini cavab verir.
- Tech: themePresets +9; quickActions QUESTION / DONT guard before change intents.

## 2.2.25

- Yan panel bağlananda axtarış qutusu dərhal açılırdı və panel hələ sürüşərkən sıra ikinci sətrə düşürdü. İndi qutu panel tam çəkiləndən sonra açılır; açılanda və bağlananda sıra bir sətirdə qalır.
- Tech: AdminPanel searchCompact: true at once on open, false 280 ms after close.

## 2.2.24

- Diaqramda axtarış: yan panel açıq olanda axtarış qutusu yer tutmur — zoom-un yanında yalnız axtarış düyməsi qalır, klik edəndə altında qutu və nəticələr siyahısı açılır (B dizaynı); sıra ikinci sətrə düşmür. Panel bağlananda yenə həmişə görünən qutu olur.
- Ctrl+F diaqramın öz axtarışını açır.
- Tech: DiagramSearch variant "drop" (.ds-pop), Ctrl+F handler; AdminPanel uses drop while a side panel is open.

## 2.2.23

- Diaqramda axtarış: addımı nömrəsi ("23", "3.1") və ya mətni ilə tapın. Redaktədə zoom-un yanında həmişə görünən qutu; Baxışda zoom-un yanında solğun axtarış düyməsi, klik edəndə eyni qutuya çevrilir. Yazanda altda uyğun addımlar (nömrə, mətn, panel) görünür; Enter və ya klik ekranı həmin addıma sürüşdürür və o 2 saniyə sarı halqa ilə işıqlanır. ↑ ↓ siyahıda gəzir, Esc təmizləyir.
- Baxış rejimindəki zoom qutusu Redaktədəki ilə eyni ölçüdə və boşluqlarla.
- "Mesaj yaz" (başqasının ekranına mesaj) qutusu yeni şərh qutusunun görünüşündə: başlıq, geniş yazı yeri, altda Göndər.
- Tech: components/diagramSearch/ (DiagramSearch.jsx bar/float, scrollToStep, .ds-hit); ZoomSlider gets process; components/presenceWrite/presenceWrite.css + PresenceLayer write box markup.

## 2.2.22

- Avtomatik oxlar sadələşdirildi: 3 xana bir sırada — Avtomatik (rəqəm və hərf), Nömrə, Hərf. "Soldan sağa" / "Yuxarıdan aşağı" götürüldü: oxun hansı tərəfdən çıxacağı formaların yerinə görə özü seçilir.
- Tech: autoArrows place/rows modes removed; 3-column tiles.

## 2.2.21

- Oxlar paneli: "Avtomatik oxlar" (B dizaynı). Formaları bir kliklə oxlarla birləşdirir, şəkilli xanalarla seçim:
  Avtomatik (rəqəm və hərf: 1 → 2 → 3.1 və A → A.1 → B), Nömrə, Hərf, Soldan sağa (sütun-sütun), Yuxarıdan aşağı (sıra-sıra).
  "Mövcud oxları saxla" (yalnız çatışmayanlar əlavə olunur) və "Yalnız seçilmiş formalar". Əlavə olunacaq oxların sayı əvvəlcədən görünür; Ctrl+Z ilə hamısı birdən geri qaytarılır.
- Tech: components/autoArrows/ (autoArrows.js planArrows/chainsFor, AutoArrows.jsx, autoArrows.css) at the top of ArrowsSection; AdminPanel passes selectedIds.

## 2.2.20

- Gemini paneli: "Avtomatik"in yanındakı mikrofon götürüldü. Sağdakı dairəvi düymə qutu boş olanda səs düyməsidir (səs dalğası ikonu) və səsli söhbəti açır; yazmağa başlayanda göndər oxuna çevrilir, mətn silinəndə yenə səs düyməsi olur.
- Tech: AiSidebar: .aip-voice removed; .aip-send.audio when the box is empty (voice feature on); pulse style for .on.

## 2.2.19

- Ölçü menyusu: "Bütün ... formalarına" bölməsində En / Hündürlük / Hər ikisi seçimi və bir düymə. Düymə nəyin tətbiq olunacağını göstərir (məs. "300 × 110 ölçünü tətbiq et"). Forma mətnindən qısa olmur; Ctrl+Z ilə geri qaytarılır.
- Tech: components/applySize/ (ApplySize.jsx, applySize.css); SelectionMenu applySizeToAll(mode) replaces applyWidthToAll.

## 2.2.18

- Gemini panelində uzun tələb ("5/6 panel, 30 addımlı diaqram qur, ox istifadə etmə") səhvən sürətli əmr kimi başa düşülürdü və "Addım tapılmadı: 5" cavabı gəlirdi. İndi sürətli ox əmri yalnız diaqramda olan iki addım nömrəsi ilə işləyir ("1-dən 2-yə ox çək"); qalan hər şey Gemini-yə gedir. Diaqramda olmayan addımı silmək tələbi də Gemini-yə gedir.
- Tech: quickActions diagramIntent: arrow rule needs exactly 2 existing step numbers and no negation, otherwise null; delete with no matching step returns null.

## 2.2.17

- Oxun mətni (məs. "Bəli") yazılandan sonra kənara klikləyəndə xana bağlanmırdı. İndi kənarda harasa (boş yer, forma, panel) klikləyəndə mətn saxlanılır və xana bağlanır.
- Tech: DiagramCanvas: document pointerdown (capture) commits the edge label editor; edgeEditOpen guard against a double commit.

## 2.2.16

- Rəng Seçimi: "Standart"-a qayıdanda bəzi formalar köhnə rəngdə qalırdı; indi hamısı dərhal standart rəngə qayıdır.
- Adlarda "i" hərfi iki nöqtəli görünürdü (məs. "Şirin"): adda "i"-nin üstündə artıq nöqtə işarəsi saxlanmışdı. İndi adlar hər yerdə (istifadəçilər, şərhlər, @ siyahısı, yuxarıdakı ad) təmiz göstərilir və yeni yazılan adlar təmiz saxlanılır.
- Tech: g2Engine observes attributeOldValue (vars removed too); accounts cleanName() (NFC, i+U+0307 -> i) in readAccounts, publicUser, sign, requireAuth, users POST/PUT, comments GET.

## 2.2.15

- Gemini diaqram qurarkən oxları buraxırdı (məs. 40 addımlıq diaqram oxsuz qalırdı). İndi diaqram göstərilməzdən əvvəl yoxlanılır: oxu olmayan, oxu mövcud olmayan addıma gedən və ya heç bir oxa bağlı olmayan addım varsa, Gemini-yə geri qaytarılır və düzəldilir. Cavab uzunluğa görə kəsilibsə, Gemini mətnləri qısaldıb tam cavabı yenidən yazır.
- "arrows" / "source"-"target" kimi başqa adla yazılmış oxlar da oxunur.
- Tech: aiSchema diagramSpecProblems() in lintActions (all views); ai.js adds a problem when out.truncated with a diagram action; aiBuild accepts edges/arrows/connections/links and source/target; SPEC prompt line on edges.

## 2.2.14

- Rəng Seçimi: yuxarıda "Hazır mövzular" (Standart, Mavi, Tünd, Yaşıl, Bənövşəyi, Narıncı, Boz, Kontrast, Qırmızı). Birinə klik proseslərin, oxların və sütunların rəngini birdən dəyişir; altda hər birini ayrıca dəyişmək olar. "Hamısına birdən" bölməsi mövzularla əvəz olundu.
- Düzəliş: rəng dəyişəndə bəzi formalar və sütun başlıqları köhnə rəngdə qalırdı (üstünə gələnə qədər); indi dərhal dəyişir.
- Tech: components/themePresets/ (presets.js, ThemePresets.jsx, themePresets.css) in ThemeSection; g2Engine redraws tracked children when an untracked element's inline custom properties change.

## 2.2.13

- Statistika (sol altdakı i): üstünə gələndə yeni qutu açılır, yan panel üslubunda. Yuxarıda 4 xana (say, qrup, alt qrup, arxiv), altda statuslar siyahıdakı status nişanlarının rəngində, yanında sayı.
- Tech: hubStats/HubStats.jsx sectionData() + .hs-box markup; hubStats.css rewritten (no SF Mono text).

## 2.2.12

- Yeni şərh qutusu (B dizaynı): başlıqda kim yazır və saat, geniş yazı yeri, altda @ düyməsi, "Kim görəcək" seçimi (Adminlər / Bir nəfərə) və Göndər.
- @ siyahısı: "Kimə yazırsınız" başlığı, hər adın yanında rəngli avatar, ad və @login.
- Açıq şərh qutusu da eyni görünüşdədir (başlıq, mətn, altda cavab yeri).
- Şərh nişanı (pin) yeni görünüşdədir: istifadəçinin rəngində, baş hərfi ilə, ucu şərhin yerindədir.
- Şərh imleci istifadəçinin öz rəngindədir.
- Tab açılanda kətan yan panel ilə eyni sürətlə daralır, boşluq görünmür; bağlananda da eyni.
- Tech: comments/compose/ComposeCard.jsx + compose.css; comments/look.js (colorFor, textOn, initial); MentionBox api (insertAt, stripMentions), header, blur race fix; commentCursor(color) sets --cm-cursor; components/panelSlide/panelSlide.css (margin-right transition, sb-open / sb-shut).

## 2.2.11

- Hizala paneli: içindəkilər panelin kənarına dəymir, digər panellər kimi boşluqla düzülür.
- Şərh tabı Paylaş-dan sonradır.
- Başlıq paneli: forma(lar) seçiləndə onların mətni burada açılır ("Seçili formanın mətni"), iki dəfə klikləmədən buradan yazmaq olar; forma mətnə görə böyüyür.
- "Bu eni bütün ... tətbiq et" düyməsi: ikon solda, mətn səliqəli sətirlərə bölünür.
- Alt Proses: içindəki iki xətt hər miqyasda eyni qalınlıqdadır.
- Tech: AlignSection uses sp-banner / sp-sec; components/metaText/SelectedText.jsx in DiagramMetaSection; .sm-apply-all; subprocess lines as SVG (SubLines for Tam, in BoxDash for Xətt/Kəsik), CSS ::before/::after hidden.

## 2.2.10

- Yeni "Hizala" tabı (Oxlar-dan sonra): seçilmiş formaları düzləşdirir. Kartlar Proseslər panelindəki kimi, Lucide ikonları ilə:
  - Üfüqi: Sola, Ortaya, Sağa; Şaquli: Yuxarı, Ortaya, Aşağı. Hamısı ən uzaqdakı formaya görə düzlənir: məsələn Yuxarı basanda yalnız aşağıda qalanlar yuxarı çəkilir, Aşağı basanda yuxarıdakılar enir. Ortaya: seçilənlərin ortasına.
  - Yana bərabər / Aşağı bərabər: kənardakılar qalır, aradakılar bərabər aralıqla (3+ forma). Eyni ölçü: hamısı ən böyük ölçüyə, hər biri öz yerində.
  - Seçilməyən formalar yerindən tərpənmir; forma başqa zolağa keçərsə o zolağa keçir. Hər əməl bir addımda Geri al ilə qaytarılır.
- Proseslər paneli: bir neçə forma seçiləndə Tam / Xətt / Kəsik və forma seçimi hamısına birdən tətbiq olunur ("Seçili N forma redaktə olunur").
- Yeni "Şərh" tabı (Paylaş-dan əvvəl): basanda siçan şərh işarəsinə çevrilir, diaqramda harada kliksəniz orada şərh açılır (Esc: ləğv). "Bura əlavə et" menyusundan "Şərh yaz" götürüldü, oradakı formalar yalnız şəkil ilə (ad üstünə gələndə çıxır).
- Bütün formaların kənar xətti eyni qalınlıqdadır və miqyasla eyni dəyişir (əvvəl Əsas Proses, Alt Proses, Gecikmə, Başlıq kiçildəndə daha incə görünürdü); Kəsik üslubunda bütün formaların kəsikləri eynidir.
- Alt Proses və Daxili yaddaş: Kəsik üslubunda içindəki xətlər də kəsikdir; Alt Prosesin nömrəsi və mətni xətdən aralı durur.
- Tech: components/alignTab (align.js, AlignSection), Diagram alignSelected (lanes refit only when a box leaves its lane, aligned again after); components/commentMode (useCommentMode); NodesSection selectedIds; CanvasAddMenu labels and comment item removed; SVG outlines no longer non-scaling; BoxDash SVG outline for box shapes (shapes/boxPath.js shared with print); dashWith on storage lines; subprocess dashed bars and padding.

## 2.2.9

- 6 yeni forma (Visio iş axını formalarından), paneldə iki tam sıra: Kart, Kağız lent, Birbaşa məlumat, Çoxlu proses, İstifadəçiyə mesaj, İstifadəçidən mesaj.
  - Küncləri digər formalar kimi yuvarlaqdır; Tam, Xətt və Kəsik üslubları işləyir (Kəsikdə Birbaşa məlumatın uc xətti də kəsikdir).
  - Oxlar formanın kənarına toxunur; mətn formanın içində uyğun yerdə durur.
  - Paneldəki şəkillər formanın özü kimidir (Kağız lentin dalğası, Birbaşa məlumatın uc xətti).
  - Çapda, PNG/PDF ixracında və Visio (.vsdx) ixracında görünür; Visio faylından gətirəndə bu adlar tanınır; Gemini də bu formaları işlədə bilir.
- Tech: nodeStyle SHAPES/SVG_SHAPES/labels/sizes card, papertape, directdata, processes, msgto, msgfrom; newShapes layers, outlines, tiles (rim line in ShapeTile), shapePadding(); ROUND_TOUCH; vsdx masters; Visio import names; aiSchema/aiImport/aiLearn.

## 2.2.8

- Zolağın üstünə gələndə çıxan böyük zolaq adı diaqramın miqyasından asılı olmayaraq eyni ölçüdədir (kiçildəndə də kiçilmir).
- Daxili yaddaş: soldakı xətt Alt Prosesin xətləri ilə eyni məsafədədir, nömrə xəttin yanında.
- Paneldəki Alt Proses və Daxili yaddaş şəkilləri diaqramdakı kimi: küncləri yuvarlaq, xətlər tam uzunluqda və kənardan eyni məsafədə.
- Qeyd mötərizəsi: oxlar yalnız sol (açıq) tərəfdən girir və çıxır, köhnə oxlar da ora keçir; birləşdirmə nöqtəsi də yalnız soldadır. Ox mötərizənin xəttinə toxunur.
- Tech: components/annotationSides (withAnnotationSides in DiagramCanvas, print and export; nearestSide; only the left handle); LanePeekName zoom prop (.lpn-text zoom 1/z); storage side line from layerD 'storageLines' (14 px in from the drawn edge); SHAPE_TILES subprocess / storage redrawn.

## 2.2.7

- Qış səhnəsi tamamilə götürüldü (qar, qar yığını, qar adamı, qar dənəsi düyməsi və developer təqvimi). Hər şey 2.2.4-dəki kimidir.
- Daxili yaddaş, Verilənlər bazası və Qeyd mötərizəsi: oxlar formanın çəkilmiş kənarına qədər gəlir (əvvəl bir neçə piksel qabaq dayanırdı).
- Alt Proses: içindəki iki xətt Daxili yaddaşdakı kimi yuxarıdan aşağıya tam uzanır.
- Çıxarış (üçbucaq), Birləşdirmə (tərs üçbucaq) və Başqa səhifəyə: mətn formanın ortasındadır, nömrə ucda qalır.
- Tech: NEW_SHAPE_POLY storage / database / annotation (drawn 2% in), ROUND_TOUCH storage; subprocess bars full height (styles.css, printDiagramSvg, diagramExport); extract / triangledown / offpage text centred. components/winter removed (the update deletes its files on the server); WinterScene out of App, SnowToggle out of HubHeader/HubBar, snow keys out of routes/settings.js. tools/make-update.mjs: MP_REMOVE lists files the update deletes.

## 2.2.6

- Qış səhnəsi, videodakı kimi:
  - Qar adamı indi rəsm kimi çəkilir: yumşaq kənarlı, dənəli qar topları, işıq yuxarı soldan düşür. Başı siçana tərəf həqiqətən dönür: gözlər və yerkökü başın üstündə sola, sağa, yuxarı, aşağı fırlanır, yandan baxanda yerkökü uzun görünür. Şərf qırmızıdır.
  - Qar adamını qarın istənilən yerində düzəltmək olar: topu yuvarladıb qarın üstündə buraxanda qar adamı orada başlayır, növbəti topları onun üstünə at.
  - Topu qardan qaldırıb istənilən yerə (aşağı da) aparmaq olar. Başqa yerə buraxanda qara dönüb dağılır.
  - Bitmiş qar adamına iki dəfə klikləyəndə yıxılıb qar topasına çevrilir. Səhifə yenidən açılanda da qar adamı olduğu yerdə qar topası kimi qalır.
  - Qazılan yerlər yağan qarla yenidən dolur.
  - Qar kartın yuvarlaq küncündən kənara çıxmır.
  - Bütün qar dənələri ağdır (açıq rejimdə nazik boz kənarla görünür).
- Tech: components/winter/paint.js (canvas ball sprites: blur edge, radial light/shade, grain); Snowman.jsx draws on canvas each frame, 3D head yaw/pitch toward the mouse, round hit areas; WinterScene: snowman anywhere (pile, fx), heap on reload (localStorage 'mp-snowheap'), double click knocks down; snowEngine: no fixed mound, inset by the card's corner radius, faster refill, fill(max) for heaps, white flakes. Grain.jsx removed.

## 2.2.5

- Qış səhnəsi: hub və bölmə səhifələrində (İş axışları, Normativ sənədlər, Şablonlar, Vəzifə təlimatları) qar yağır. Developer hər il üçün başlama və bitmə gününü qoyur (standart 15 dekabr - 15 yanvar): o gün hamıda öz-özünə çıxır, son gündən sonra gedir.
  - Siçanı yaxınlaşdıranda qar dənələri kənara qaçır.
  - Qar 1-ci qrupun üstünə yığılır, hubda isə hər bölmə kartının üstünə ayrıca (aralarda qar asılı qalmır, kənarlarda kartın üstünə enir). Siçanı qarın üstündən sürətlə keçirəndə qar süpürülüb tökülür.
  - Qar adamını özün düzəldirsən: qarın üstünə bas və yana sürüklə, qar topu yuvarlandıqca böyüyür və qarı götürür. Topu qaldırıb sağ uca, qar adamının yerinə burax (başqa yerə buraxsan dağılır). Üç top qoyanda gözləri, yerkökü burnu, qolları və şərfi çıxır. Bitəndən sonra üstünə gələndə əl yelləyir, klikləyəndə hoppanır və qar atır. Düzəltdiyin bu brauzerdə qalır.
  - Qar əl ilə çəkilmiş kimi: kələ-kötür kənarlar, düz ağ rəng və incə dən, kölgə və keçid rəngi yoxdur.
  - Yuxarı zolaqda qar dənəsi düyməsi (yalnız qar mövsümündə görünür) qarı bu brauzerdə söndürür/açır. Developer üçün bu düymə paneli açır: Hamı üçün açıq/bağlı, Başlayır və Bitir günləri (gün və ay), Yadda saxla; və bu brauzerdə önizləmə (Tarixə görə / Həmişə göstər / Göstərmə). Hərəkəti azaltma ayarı olanda qar yerində durur.
- Tech: settings.json snow_on / snow_from / snow_to (MM-DD), PUT only by the developer; components/winter (WinterScene, snowEngine canvas with several piles and dig/fill/burst, Snowman, blob.js lumpy outlines, Grain.jsx noise filter, SnowToggle, season.js; localStorage 'mp-snow', 'mp-snowman'); App renders WinterScene on hub/diagrams/pdfs/templates/jobs; SnowToggle in HubHeader and HubBar.

## 2.2.4

- Formanı paneldən diaqrama sürükləmə yeni dizaynla (A, "Yalnız forma"): kursorun yanında paneldəki kart artıq gəlmir. Diaqramda yalnız formanın özü görünür: düşəcəyi yerdə, real ölçüdə, açıq rəngdə, kəsik çərçivə ilə, nömrəsi və adı ilə. Buraxanda forma həmin yerdə yaranır.
- Tech: components/dropGhost (DropGhost.jsx + dropGhost.css) replaces the tile image ghost in DiagramCanvas; AdminPanel onDragStart sets a 1 px see-through drag image.

## 2.2.3

- Saxlanılan məlumat: mətn sıxılıb dar sütuna düşürdü ("Yen / i add / ım"). Düzəldildi: mətn formanın enində bir sətirdə yazılır, redaktə qutusu da enlidir.
- Yan panel açıq olanda miqyas (zoom) zolağı panelin altında qalmır, sola, panelin yanına keçir. 2.2.2-də diaqramla panel arasında qalan boşluq götürüldü.
- Dairə: nömrə yuxarıda, mətn ortada (üçbucaq kimi). Başqa səhifəyə: nömrə aşağıda, ucda (tərs üçbucaq kimi).
- Çoxlu sənəd (Tam): ön vərəqə də ağ kənar verildi, indi üç vərəq ayrı görünür (əvvəl iki kimi görünürdü).
- Tech: solid documents front sheet white edge (styles.css + newShapeMarkup); .node.circle / .node.offpage .num absolute (top 20% / 80%); .node.roundright right padding from the box (h * 0.2 + 14 px) in DiagramCanvas and printDiagramSvg (the % padding was relative to the canvas); .zoom-group.beside-sidebar margin-right; diagram-container marginRight back to 400.

## 2.2.2

- Yeniləmə mərkəzi: Yayımla düyməsinin yanında "Hamını dərhal yenilə" açarı var. Açıq olanda Yayımla basılan kimi bütün açıq səhifələr (redaktə edilən də) geri sayım olmadan yeni versiyaya keçir. Bağlı olanda hamı yeni versiyanı dərhal görür və adi 60 saniyəlik geri sayım başlayır (əvvəl bir dəqiqəyə qədər gözləyirdi).
- Formanın menyusunda ID-nin altında "Nömrəni şəkildə göstərmə" açarı: nömrə məlumatda qalır (oxlar, hesabat, axtarış), sadəcə formada görünmür. Bütün formalarda işləyir.
- İki "Gecikmə" düzəldildi: ikincisi əslində "Saxlanılan məlumat" (Stored data) formasıdır. İndi adı və şəkli düzgündür: sol tərəfi Gecikmənin yumru ucu kimi yarımdairə, sağ tərəfi içəri əyik, nömrə solda. Visio-dan gələn "Stored data" da bu formadır.
- Tech: POST /update/publish takes instant, stores info.instant, broadcastAll('ui-published'); PresenceLayer -> 'mp-ui-published' -> UpdateCenter refresh; AutoUpdater switches at once for instant versions (not the developer). SelectionMenu .sm-hide-num toggles node.hideNum. roundright = Stored data in shapes/newShapes.js (storedDataD/storedDataPoly follow the box size; layerD), label "Saxlanılan məlumat", vsdx master "Stored data", AI schema text.

## 2.2.1

- Sənəd sətri yeni dizaynla (Normativ Sənədlər, Şablonlar, Vəzifə Təlimatları): ad və ikinci ad solda, status sağda; altda fayl düyməsi (ikon, ad, PDF / WORD, ölçü; basanda açılır, kiçik qələm adı dəyişir), sağda Bax, Yüklə, Faylı dəyiş, Redaktə, Arxiv. Uzun fayl adı "…" ilə qısalır, sıra bir sətirdə qalır.
- Açıq qovluğun fonu #f4f7fa, bağlı qovluq ağdır.
- Sətrin sol tərəfinin kəsilməsi düzəldildi: başqa ölçülü pəncərədə qoyulmuş şərh nişanı səhifəni yana sürüşdürürdü; nişan səhifənin içində qalır, səhifə yana sürüşmür.
- Sətri və ya qovluğu sürükləyəndə yuxarı / aşağı kənara yaxınlaşdıqda səhifə özü sürüşür.
- Qovluğa sürükləyəndə çərçivə yaşıl yox, əsas rəngdədir.
- Panelin tam adı: hündür panelin yuxarısı sürüşüb görünməyəndə ad ekranın yuxarısında, panelin görünən hissəsində çıxır.
- Tech: components/fileButton (FileButton + css), PdfList actions row; comments/anchors.js clamp for page pins + html/body overflow-x: clip; lib/dragAutoScroll.js (installed in main.jsx, 150 ms watchdog); .group-card.open #f4f7fa; drag-nest var(--primary); LanePeekName viewTop (stays in the visible part of the lane).

## 2.2

- Telefon görünüşü (dizayn B, "Alt zolaq"): 640 px-dən dar ekranda hər səhifədə altda əsas düymələr zolağı var.
  - Hub: Hub, Axtar (İş axışlarında axtarışı açır), Gemini, Mən (ad, görünüş, səs, Çıxış).
  - Siyahılar: Hub, Axtar, Hesabat, Yeni; yuxarıda Geri və bölmənin adı. Qovluq sətri bir sətirdir, düymələri ⋮ arxasındadır.
  - Diaqram: Təqdimat, Redaktə, Gemini, Daha (Tam en, status və s.); redaktədə Baxış, Geri al, İrəli, Daha. Başlıq siyahısı ekrana sığır.
  - Hesabat: Excel, Yeni sətir, Arxiv, Daha. Təqdimat zolağı telefonun eninə sığır.
  - Kompüterdə heç nə dəyişmir.
- Uclu şəkillərin (üçbucaqlar, romb, paraleloqram, trapesiya, sənəd və s.) küncləri adi qutu kimi yumrudur (ekranda, çapda, SVG-də); oxlar yumru uclara toxunur.
- Sənədlər yığını: nömrə solda, mətn ön vərəqin ortasında.
- Panel menyusunun başlığında uzun ad menyunun içində qalır (2 sətir, sonra "…").
- Tech: components/mobile (MobileBar + mobile.css, body.mb-sheet-open shows .topbar .top-right as a sheet, mb-search-open, group-more-m); components/shapes/roundedShape.js (roundedPolygonD / roundedPathD in px, ShapeBg ResizeObserver, anchor on the rounded outline, print + export); documents padding on the front sheet; sel-ctx-header line clamp.

## 2.1

- Şəklin mətnini yazarkən kənara basanda (sol və ya sağ düymə) yazı bitir və saxlanılır; əvvəl redaktor bağlanmırdı.
- Yan menyu (ID, Mətn, Popup): yazdığınız menyudan kənara basanda da saxlanılır. ID Enter ilə də saxlanılır.
- Mətndə siyahılar: "1. " yazın, Enter növbəti nömrəni əlavə edir; "* " və ya "- " nöqtəyə (•) çevrilir; boş sətirdə Enter siyahını bitirir. Shift+Enter və ya Alt+Enter: yeni sətir. Sətirlər şəkildə də sətir-sətir görünür.
- Yazı bitəndə artıq boşluqlar təmizlənir: ardıcıl 3 və daha çox boş sətir 1 boş sətirə enir, sözlər arasındakı çoxlu boşluq birə enir, əvvəldəki və sondakı boş sətirlər tam silinir.
- Sənəd şəklində uzun mətn dalğalı alt kənara keçmir (yazarkən də, saxladıqdan sonra da, çapda da); qısa qalmış köhnə sənəd şəkilləri açılanda özü uzanır.
- Sətirlərə bölünmüş və ya siyahılı mətn bütün şəkillərdə soldan yazılır; sənəd şəklində mətn həmişə soldandır.
- Tech: canvas onMouseDownCapture blurs .node-text-edit; SelectionMenu blurs its active field before closing, IdField (Enter / blur / unmount); components/textEdit/listTyping.js (listKeyDown) and cleanText.js; .node .text white-space: pre-line; document edit box margin-bottom 20%; document padding-bottom 18% (documents 24%) in the editor and print layout, autoNodeHeight /0.8 (/0.7); .text.multi left.

## 2.0

- Yeniliklər turu yeniləndi (adminlərə bir dəfə göstərilir), yeni şəkillərlə: qaranlıq görünüş (Açıq / Avto / Qaranlıq), diaqram başlığı (qovluq və diaqram), hesabatlar arasında keçid, Təqdimat zolağını istənilən kənara aparmaq, "Hey Gemini" səslə idarə.
- Hesabat səhifəsi: başlığa basanda bütün bölmələrin hesabatları açılır, birini seçib keçin. Bölmə adı artıq kəsilmir.
- Yoxlama xətası düzəldildi: "Ox ... fiqurun kənarından başlamır". Ox düzgün idi (1.9.48-də düz xəttə çəkilmişdi), yoxlama bunu tanımırdı.
- Alt qovluq nömrələri (24.1) üçün xana genişlənir, sıxılmır.
- Başlıq popupundakı axtarış sahəsi naviqasiya panelindəki axtarışla eyni hündürlükdədir (30 px).
- Qovluq sətirlərinin fonu ağdır.
- Panelin tam adı: baxışda və Təqdimatda siçanı soldakı panel adının üstündə 1 saniyə saxlayın, diaqram bulanıqlaşıb solğunlaşır, panelin tam adı böyük yazı ilə görünür (redaktədə yox). Qara qutu (brauzer ipucu) götürüldü.
- Təqdimat: yuxarı panel gizlənir, diaqram bütün hündürlüyü tutur; ✕ basanda geri gəlir. Zolaq yalnız aşağı, yuxarı və sağa yerləşir (sol panel adları üçündür).
- Baxışda şəklin məlumat pəncərəsi: yalnız diaqram və oxlar bulanıqlaşır, açılan şəkil aydın qalır; yuxarı panel və panel adları bulanmır.
- Miqyas sürgüsü: iki dəfə basanda 100%-ə qayıdır; ətrafındakı çərçivə götürüldü.
- Təqdimat zolağının yeni dizaynı (B1 Z): addım xətti (basanda o addıma keçir), "Addım 3 / 13", Məlumat (kart ikonu), − 4 san +, Bitir. Sağda sütun: sözlər və xətt yoxdur, sürət yalnız rəqəm; diaqram hündürdürsə (eni boyundan az) addım xətti sütunun sağında görünür. Yuxarıda yerləşəndə ekranın lap yuxarısında durur (boşluq qalmır).
- Tech: components/lanePeek (useLanePeek 2 s, LanePeekBlur backdrop 72% + blur, LanePeekName in the rail layer, not in edit mode), lane-label title removed; .topbar.is-hidden slides away + .diagram-wrap.presenting full height; usePresentDock SIDES without left; present bar B1 Z (.pb-b: pb-row, pb-info, pb-speed, pb-exit, pb-track, pb-tall when lanes are taller than the boxes are wide), top dock 14px; .modal-backdrop no blur, all edges + neighbours dim in Baxış; .zoom-range reset + dblclick 100%.
- Tech: selfcheck slid() accepts an end slid along a slanted edge; components/reportSwitch (ReportSwitch.jsx + css), SheetsPage reportKinds/onSwitchReport, App key={sheetsKind}; .group-head .folder-no width auto + tabular-nums; .dsw-search 30px; .group-head background var(--surface); WhatsNew TOUR_ID v2.0 with darkmode/titlebox/reportswitch/presentbar/voice images.

## 1.9.48

- Birləşmə nöqtələri (dairəciklər) indi şəklin öz kənarında durur: paraleloqram, trapesiya, üçbucaqlar, əl ilə daxiletmə, sənəd və s. Əvvəl ətrafdakı qutunun kənarında havada dururdular. Oxlar da elə həmin nöqtəyə gəlir.
- Bir-iki piksel fərqlə yan-yana duran şəkillər (məsələn iki sənəd) arasındakı oxda kiçik pillə yox oldu: ox düz xətt olur.
- Gecikmə şəkli seçiləndə ətrafında görünən əyri xətlər düzəldildi.
- Üçbucaqlar: nömrə dar ucda (yuxarı üçbucaqda yuxarıda, tərs üçbucaqda aşağıda), mətn geniş hissədə; uzun söz şəkildən çıxmır, sətrə keçir.
- Başlıq popupundakı axtarış sahəsi sıxılırdı: indi siyahı səhifəsindəki axtarış kimi rahat və hündürdür.
- Tech: anchor() casts straight in from outside the box at the offset (point stays level); straightened() lets slanted ends slide; dotAt() puts link dots at anchor(); delay border-radius from h; extract/triangledown .num absolute in the tip, text overflow-wrap; .dsw-search flex: none (popup flex column shrank it).

## 1.9.47

- Panel xətası düzəldildi: bir paneldə şəkil əlavə edəndə yuxarıdakı panellər də böyüyürdü. Səbəb: Gemini (və ya "Panel əlavə et") bir anda bir neçə panel yaradanda onlara eyni kod verilirdi. İndi hər panelin öz kodu var; əvvəl belə saxlanmış diaqramlar açılanda özü düzəlir.
- Panelin alt kənarına iki dəfə basın: panel içindəki şəkillərə görə avtomatik hündürlük alır.
- Əllə dartılmış panel hündürlüyü səhifə yenilənəndə itmir.
- Ctrl+C / Ctrl+X / Ctrl+V: redaktə rejimində seçilmiş şəkilləri (aralarındakı oxlarla) kopyalayın, kəsin, yapışdırın. Başqa diaqrama da yapışdırmaq olar; siçan diaqramın üstündədirsə, şəkillər oraya düşür.
- Tech: laneRepack.js newLaneId + splitSharedLaneIds (repackLanes and normalizeProcess repair shared lane ids, minH kept); DiagramCanvas lane-resize onDoubleClick -> onLaneAutoFit; components/clipboard/diagramClipboard.js (localStorage mp-diagram-clip, paste at pointer, new step ids, panel by drop point).

## 1.9.46 (2026-12-23)
- Gemini: diaqramda panel əlavə edəndən sonra bir dəqiqəlik "Sənəd oxunur…" gözləməsi yoxdur
  - dəyişiklikdən sonrakı şəkil yoxlaması yalnız addım, ox və ya düzülüş dəyişəndə olur (panel və mətn dəyişikliyində yox), həmişə tez düşünür
  - gözləyəndə "Nəticə yoxlanılır…" yazılır; kartda artıq "orijinal sənədlə müqayisə" yazılmır
- Gemini açıq səhifəni özü bilir: diaqram açıqdırsa, başqa diaqramın adını demədən istədiyiniz hər şey (panel, addım, ox ...) açıq diaqramda edilir; link yapışdırmaq və ya ad demək lazım deyil
- 1.6.6-1.9.45-dəki hər şey də bu paketdədir

Tech: AiSidebar LOOK_ACTIONS (no look-back for add_lane/delete_lane/update_node), resultCheck thinking low, lookingBack label, autocheck card text; aiSchema WORK_STYLE open-page rule.

## 1.9.45 (2026-12-23)
- Diaqram başlığı iki hissəli (yenə bir qutu): qovluq adına basanda bütün qovluqlar açılır (nömrə, ad, diaqram sayı, axtarış); qovluq seçəndə onun diaqramları göstərilir ("‹ Qovluqlar" ilə geri); diaqram adına basanda bu qovluğun diaqramları açılır
- "Yeni qrup" pəncərəsindəki "Test qovluğu" seçimi dizayndakı kimi açar (switch) oldu; böyük hərflər düzəldi
- 1.6.6-1.9.44-dəki hər şey də bu paketdədir

Tech: DiagramSwitcher open = 'folders' | 'items', fid for the listed folder, folder tree with Home numbers (test + realNo), .dsw-part halves; NameModal test option is a role="switch" button (devTest.css).

## 1.9.44 (2026-12-23)
- İstifadəçi (yalnız baxır) hesablarında qovluq icazəsi (A dizaynı): Hesablar pəncərəsində hər bölmənin sətrində "Hamısı / N qovluq" düyməsi; altında o bölmənin qovluqları (nömrələri ilə), istəniləni seçin
  - seçilmiş qovluq alt qovluqları ilə birlikdə görünür; "Hamısı" sonra yaranan qovluqları da əhatə edir (əvvəlki kimi)
  - alt qovluq seçiləndə üst qovluq yalnız yol kimi görünür (öz diaqramları yox)
  - qovluqların nömrəsi adminlərdəki kimi qalır (məs. 5 Hüquq onda da 5-dir)
  - bunu server edir: icazəsiz qovluqlar, içindəkilər və onlara bağlı hesabat sətirləri ona heç göndərilmir; adı ilə açmaq "tapılmadı" deyir; heç bir elementə bağlı olmayan hesabat sətirləri görünür
  - hesablar siyahısında "(N qovluq)" yazılır
- 1.6.6-1.9.43-dəki hər şey də bu paketdədir

Tech: accounts.js FOLDER_KINDS/cleanFolders/foldersOf (+ publicUser, users.js create/update/list), auth.js req.user.folders live; devOnly.js viewFor (dev hiding + chosen folders + way-in + realNo), strip/guardSection by view, hiddenItemIdsFor(req, kind) in sheets.js; components/accounts/FolderPicker.jsx (+css), AccountsCenter AccessPicker folders; Home/PdfList/DiagramSwitcher use g.realNo.

## 1.9.43 (2026-12-23)
- Developer üçün test qovluqları (A dizaynı), dörd bölmənin hamısında:
  - "Yeni qrup" pəncərəsində yalnız developerə görünən "Test qovluğu" seçimi (yalnız əsas səviyyədə)
  - test qovluqları adi qovluqlardan sonra, "Test qovluqları" xəttinin altında; nömrələri ayrıdır: T1, T2 (içində T1.1 ...), adminlərin 1, 2, 3 nömrələri dəyişmir
  - nişanı kəsik sarı çərçivəli, adın yanında "Test" yazısı
  - qovluq, alt qovluqları, içindəki diaqram və sənədlər, onlara bağlı hesabat sətirləri yalnız developerə görünür; bunu server özü edir: başqalarına heç göndərilmir, adı ilə sorğu edənə "tapılmadı" deyilir
  - hesabatda başqaları üçün qalan sətirlər yenə 1, 2, 3 ... nömrələnir; "hamısını arxivlə / təmizlə / bağla / ayır" developerin gizli sətirlərinə toxunmur
  - Gemini başqalarına test qovluqlarını oxumur və öz yaddaşına yazmır
- 1.6.6-1.9.42-dəki hər şey də bu paketdədir

Tech: backend/services/devOnly.js (hiddenGroupIds, guardSection: res.json strip + router.param id/gid 404, hiddenItemIds, devOnlyFlag, homeWithoutHidden, askerContext); wired in routes processes/pdfs/templates/jobs (+ group create flag), sheets (rows, archive, link candidates, per-row guard, bulk actions on visible rows), ai.js (AsyncLocalStorage), aiRead/sections.js, aiBrain.js, aiLearn.js. Frontend: components/devTest/ (orderRoots, rootNumber, inTestFolder, css), Home/PdfList root order + T numbers + divider + tag, NameModal withTestSwitch, api createGroup(devOnly), DiagramSwitcher numbers.

## 1.9.42 (2026-12-23)
- Diaqram başlığı yeni görünüşdə (A dizaynı): "Geri" ayrıca kvadrat düymədir; başlıq bir qutudadır: qovluq › nömrə nişanı + ad; basanda siyahı açılır
  - siyahıda axtarış qutusu həmişə var (Enter ilk tapılanı açır), sətirlər qovluq siyahısı kimi tək xətt: nömrə, ad, status; açıq olan diaqramın sol kənarı mavidir
- Dörd hesabat səhifəsinin yuxarısı da eyni üslubda: Geri qutusu, bölmə › hesabat adı qutusu, düymələr 30px kvadrat qutular
- Düzəliş: "Yeni qrup" pəncərəsində struktur adları siyahısı pəncərənin altında kəsilirdi; indi pəncərənin içində açılır. Yanındakı ⌄ düyməsi ad qutusu ilə bir parçadır
- 1.6.6-1.9.41-dəki hər şey də bu paketdədir

Tech: DiagramSwitcher renders the title button (data read on open of the diagram), diagramTitle/diagramTitle.css (also report header in SheetsPage), Diagram.jsx back chip icon-only; styles.css .nm-sheet-menu static in a wrapping .nm-name-row (the card's G2 clip cut the absolute list).

## 1.9.41 (2026-12-23)
- Təqdimat zolağında qovluqlardakı kimi tutacaq (⠿): zolağı sürüşdürüb aşağıya, yuxarıya (sətir kimi), sola və ya sağa (sütun kimi) qoyun; sürüşdürərkən düşəcəyi kənar işıqlanır; seçim bu brauzerdə yadda qalır
- Təqdimatın sürət zolağı miqyas zolağı ilə eyni görünüşdədir
- 1.6.6-1.9.40-dakı hər şey də bu paketdədir

Tech: presentBar/usePresentDock.js (pointer drag, nearest edge, localStorage mp-present-dock), Diagram.jsx bar gets the grip + pb-dock-* class, presentBar.css column layout (vertical range via writing-mode), .pb-zone preview; speed input uses .zoom-range.

## 1.9.40 (2026-12-23)
- Yeni "Yüklənir" animasiyası (I dizaynı): 3 x 3 yumru kvadrat, sol yuxarı küncdən dalğa keçir; eni və hündürlüyü eynidir; səhifələrdə böyük, panellərdə orta, düymələrdə kiçik
- Düzəliş: "Fon" ağ / qara dəyişəndə kənar xətli qutular rəngini gecikmə ilə dəyişirdi; indi hamısı birdən dəyişir (görünüş dəyişəndə də)
- 1.6.6-1.9.39-dakı hər şey də bu paketdədir

Tech: MpLoader draws a 3x3 grid (delays by row+column), mpLoader.css rewritten; theme.js adds html.theme-switching for two frames on a theme/canvas change, theme-dark.css turns transitions off under it.

## 1.9.39 (2026-12-23)
- Ana səhifə ikonları açılışdan sonra hər 10 saniyəlik fasilədən sonra dördü birlikdə yenidən oynayır (siçan üstündə olanda da oynayır); gizli vərəqdə və "hərəkəti azalt" ayarında oynamır
- 1.6.6-1.9.38-dəki hər şey də bu paketdədir

Tech: HubGif CYCLE = longest GIF (3600 ms) + 10000 ms, setInterval sets intro, skipped when document.hidden or reduced motion.

## 1.9.38 (2026-12-23)
- Ana səhifə kartlarında ikonun kvadratı 76px-dən 80px-ə böyüdü; ikonun özü (74px) olduğu kimi qalır
- 1.6.6-1.9.37-dəki hər şey də bu paketdədir

Tech: hubTiles.css .hub-tile-icon 80px.

## 1.9.37 (2026-12-23)
- Ana səhifə ikonlarında qara xətlər proqramın öz mavisindədir (#3a7894); firuzəyi hissələr və animasiya sürəti olduğu kimi qalır; qaranlıqda açıq mavi görünür
- 1.6.6-1.9.36-dakı hər şey də bu paketdədir

Tech: assets/hubgif/*.gif|png recoloured per pixel (white/cyan/black mix, black share -> #3a7894), one shared palette, per-frame durations kept.

## 1.9.36 (2026-12-22)
- Yeni "Yüklənir" animasiyası (A dizaynı): kiçik proses xəritəsi özünü çəkir: üç qutu növbə ilə yanır, aralarındakı oxlar çəkilir
  - bütün proqramda dönən dairənin yerinə: səhifələrdə böyük (altında "Yüklənir..."), panel və siyahılarda orta, düymələrin içində kiçik
  - qaranlıqda açıq mavi; "hərəkəti azalt" ayarında hərəkətsiz
- 1.6.6-1.9.35-dəki hər şey də bu paketdədir

Tech: components/loader/ (MpLoader.jsx: MpLoader + default Loader2 stand-in, drops *spin* classes; mpLoader.css em-sized); icons.jsx re-exports it as Loader2; 11 files switched from lucide Loader2; page states size="page" in Home, Diagram, PdfList, App boot; inline in DiagramSwitcher, HubStats.

## 1.9.35 (2026-12-22)
- Ana səhifə hər açılanda (girişdən sonra və ya Geri ilə qayıdanda) dörd ikonun hamısı bir dəfə birlikdə oynayır, sonra dayanır; siçan kartın üstünə gələndə yenə oynayır
- Düzəliş: tək şərhə basanda səhifə görünməyən yerə gedirdi
  - Gemini söhbətindəki şərhdə Gemini paneli özü açılır
  - şərhin yeri indi ekranda deyilsə səhifə heç yerə getmir: siyahı açılır və şərhin altında bu barədə qeyd yazılır
- 1.6.6-1.9.34-dəki hər şey də bu paketdədir

Tech: HubGif intro (LENGTH per GIF, starts when the blob is ready); jumpTo waits for a visible pin/row (offsetWidth), onMissing → OpenList with missingId note; AiHost listens to window 'mp-ai-show'.

## 1.9.34 (2026-12-22)
- Təqdimat zolağı yeni görünüşdə (A dizaynı): bir qutu, 30px kvadrat düymələr, oynat/dayandır tək mavi kvadrat, nazik ayırıcılar, sürət zolağı nazik xətt və yumru tutacaqla; düymələr əvvəlki kimi işləyir
- Ana səhifə kartlarında sizin animasiyalı ikonlarınız: siçan kartın üstünə gələndə animasiya əvvəldən başlayır, çəkiləndə dayanır
  - işıqlıda ağ fon karta qarışır; qaranlıqda şəkil tərsinə çevrilir (qara xətlər ağ olur, firuzəyi qalır) və fon görünmür
- 1.6.6-1.9.33-dəki hər şey də bu paketdədir

Tech: components/presentBar/presentBar.css (.present-bar.pb-a), --pct on the speed range; components/hubTiles/HubGif.jsx (png still, blob URL per hover restarts the GIF, idle preload, reduced motion stays still), assets/hubgif/*.gif|png (160px, ffmpeg palette 32), hubTiles.css blend (multiply / invert + screen); hubIcons.jsx removed.

## 1.9.33 (2026-12-22)
- "N açıq şərh" düyməsi işləyir: bir şərh varsa birbaşa ona keçir; çoxdursa axtarışlı siyahı açılır (kim, nə vaxt, mətn, harada). Seçəndə bağlı qovluq özü açılır, səhifə şərhə gedir, sətir və nişan 2 saniyə yazanın rəngində işıqlanır
- Qaranlıqda diaqram fonu avtomatik qaradır; ağ vərəq "Fon" düyməsi ilə seçilir
- Qara fonda zolaq başlıqlarının altındakı açıq boz zolaq yoxdur
- Qaranlıqda forma şəkilləri (Proseslər paneli, əlavə menyusu) ağ deyil: Xətt və Kəsik formaların içi tünddür
- Diaqramda kənar xətli və kəsik qutuların içi qaranlıqda tünddür
- Sürüşdürmə zolağı işıqlıda da qaranlıqdakı kimi: dolu, yumru, açıq boz (mavi deyil); küncdəki ağ kvadrat yoxdur
- Ana səhifə ikonlarının xətti bir az qalındır
- Profil dairəsindəki hərf və canlı kursorların altındakı ad nömrə şrifti ilə (yumru)
- 1.6.6-1.9.32-dəki hər şey də bu paketdədir

Tech: comments/jump/ (OpenList.jsx, jumpTo.js, jump.css), window.__mpSel {label, reveal} in Home.jsx and PdfList.jsx, CommentsLayer count is a button; theme.js getCanvas default dark; --stroke-bg/--shape-tile-bg in dark, ShapeTile colours via style (var works); rail-layer black on dark canvas; ::-webkit-scrollbar thumb #d4d4d4 / #333, corner transparent; --font-num on avatar letters and cursor tags.

## 1.9.32 (2026-12-22)
- Qaranlıq görünüş neytral bozdur (A rəngləri): mavi-firuzəyi çalar yoxdur, kölgələr qaradır; mavi yalnız nömrə nişanlarında, düymələrdə, keçidlərdə və ikonlarda
- Ana səhifə kartlarında sadə xətli ikonlar (mockupdakı kimi), işıqlı və qaranlıqda
- Adınızın dairəsi canlı kursorunuzun rəngindədir
- Qaranlıqda diaqram fonu: miqyas zolağının yanında ayrıca "Fon: ağ / qara" düyməsi (baxış və redaktə rejimində); yalnız ekrana təsir edir, çap, PDF və ixrac ağ qalır
- Qaranlıqda miqyas zolağının xətti artıq ağ deyil
- Düzəliş: başlığın yanındakı qələm siçanı başlıqdan qələmə aparanda yox olurdu
- Yeniliklər turu: diaqram fonu (yalnız adminlər)
- 1.6.6-1.9.31-dəki hər şey də bu paketdədir

Tech: darkCss.js — blue-gray tints (hue 170-235) map to neutral gray, box-shadow/text-shadow to black, gradients handled, twins wrapped in :where() (no added specificity), diagram area excluded unless html[data-canvas="dark"]; theme.js getCanvas/setCanvas (mp-canvas); theme/CanvasToggle.jsx in .zoom-dock (view) and .zoom-group (AdminPanel); hubTiles/hubIcons.jsx (Tabler MIT paths); theme/userColor.js mirrors presence colorFor; dialogs.css home-title padding-inline + delayed hide.

## 1.9.31 (2026-12-22)
- Ana səhifə yeni görünüşdə (A dizaynı):
  - yuxarı zolaq bölmə səhifələri ilə eyni 30px düymələrdədir: saat | tarix, ad (rol və versiya ilə), Hesablar, Fəaliyyət, versiya (developer), görünüş, səs, Çıxış
  - bölmə kartları nazik çərçivəli, ikon yumşaq kvadratda, altında neçə diaqram / sənəd / şablon / təlimat olduğu yazılır
  - hər kəs adının yanında hansı versiyada olduğunu görür (yeniləmə zəngi yenə yalnız developerdədir)
- Qaranlıq görünüş: ana səhifənin yuxarısında İşıqlı / Avtomatik / Qaranlıq düyməsi
  - seçim bu brauzerdə yadda qalır; Avtomatik kompüterin ayarı ilə dəyişir
  - bütün səhifələr, panellər, pəncərələr qaranlıq olur; diaqramlar ağ vərəq üzərində qalır
  - logo qaranlıqda açıq hərflərlədir; səhifə açılanda ağ yanıb-sönmür
- Yeniliklər turu: yeni ana səhifə və qaranlıq görünüş (yalnız adminlər)
- 1.6.6-1.9.30-dakı hər şey də bu paketdədir

Tech: theme/ (theme.js, ThemeToggle, theme-dark.css: html[data-theme], .diagram-container/.diagram-canvas keep light vars), build/darkCss.js Vite plugin (dark twin for every fixed light colour in app CSS), index.html early theme script, header-logo-dark.svg + useLogo, components/hubHeader/, components/hubTiles/ (HubTile, hubCounts via HubStats loaders, transparent icons 1t-4t.png), version badge in HubAccount, WhatsNew TOUR_ID v1.9.31.

## 1.9.30 (2026-12-22)
- Sürətli əmrlər: sizin serverdəki Yoxlamanın göstərdiyi səhvlər düzəldi (yoxlama 99,8%):
  - "neçə dənə diaqram var" artıq yalnız təsdiqlənmişləri saymır (bütün diaqramları sayır) — "dənə" ingiliscə "done" sayılırdı
  - qovluğu adla açmaq: "… folderini visit" yükləmə deyil, "… şöbəsini dön" status deyil, "… open up" köçürmə deyil, "вернись", "Manevra və planlama ofisi" (adın içində "planlama" status sayılmır), "Təmir və qovluğu", "Arxiv 2025 qovluğunu aç" (adda il)
  - "hey gemini bağla" "Hey Gemini"-ni söndürür (paneli bağlamır)
  - "2-nin içinə 3-ü köçür", "move 3 into 2", "create folder Sales in folder 2" düzgün istiqamətdə
  - Developer pəncərəsinin yoxlaması paneldəki düymə qaydası ilə eyni (əvvəlki, əvvəlki səhifə, şərhləri göstər, həll olunanları göstər, hamısını bağla)
- 1.6.6-1.9.29-dəki hər şey də bu paketdədir

Tech: quickActions — formats strict, statuses verb-strict, status word inside a name before its noun dropped, order words need a number, restore-only V gets open, long numbers absent on page = name part, "və" kept inside names, inside-mark ownership (Az after gen, En before number), Russian "в" removed; quickCommands — panel phrase longest wins; quickInfo — strict status match in counts; quickDryRun — whole button phrases, page-only override.

## 1.9.29 (2026-12-22)
- Developer: "Sürətli əmrlər" artıq ayrı, böyük pəncərədir (B dizaynı). Developer səhifəsində qısa kart (rəqəmlər + "Sürətli əmrləri aç"); pəncərədə sol menyu:
  - Sına: cümlə yazın, nə edəcəyini görün (heç nə icra olunmur), seçilmiş səhifənin real siyahısı ilə
  - Əmr növləri, Sözlər, Öz cümlələrim (əvvəlki kimi)
  - Cümlələr (yeni): bütün cümlə formaları nömrələnib (sizin siyahı ilə milyonlarla); hər səhifədə 40 cümlə, hər biri panelin özü ilə yoxlanır (✓ / ✗); növə görə filtr, istənilən səhifəyə keçid, təsadüfi səhifə, bütün cümlələrdə axtarış; cümləyə klik onu Sına-ya qoyur
  - Yoxlama (yeni): hər növdən təsadüfi 100-3000 cümlə yoxlanır, faiz və başa düşülməyən cümlələr göstərilir
- Yoxlamanın tapdığı səhvlər düzəldi (86% → 99%): "götür at", "aradan qaldır" silmədir (köçürmə yox); "keç", "gedək", "перейди" kimi sözlərlə qovluğu adla açmaq; "açıver" arxiv sayılmır; "Hüquq şöbəsini aç" iki Hüquq qovluğundan düzgününü seçir; "şöbəsini" artıq rusca "соедини" sayılmır; "pdf yüklə" İş Axışlarında qovluğu yükləyir; "salamlar", "history" düzgün; "açar mısın", "gösterir misin", "pull up" başa düşülür; "təqdimatdan çıx" Təlimatlar səhifəsi sayılmır
- 1.6.6-1.9.28-dəki hər şey də bu paketdədir

Tech: quickCommands/ QuickCommandsSection.jsx = card, QuickCommandsWorkspace.jsx = portal window (sidebar), quickDryRun.js (loadEnv, classify in panel order, dryRun, cached uiWords), quickSentences.js (mixed-radix templates over live word lists + page data, sentenceAt, fits), SentencesView.jsx, CheckView.jsx. Matcher: verbs <7 letters no slips, longer one slip same first letter; two slips only for 8+ letter words; OPEN multiword split; open words add 'open' intent; delete beats move without a place; archive noun strict; per-view OBJ; name tie-break with the noun; matchInfo before page names; question particles as filler.

## 1.9.28 (2026-12-22)
- Bir cümlədə bir neçə əmr: "birinci qrupu aç, sonra 1.4-ü aç", "3-cü qovluğu aç və 3.1-i müzakirədədir et" (vergül, "sonra", "ardınca", "və", "then" ilə). Əmrlər ardıcıl işləyir; biri başa düşülməsə cümlə əvvəlki kimi bütöv işlənir
- Qovluğun içindəki nömrə: "birinci qovluqdakı dördüncü iş axışını aç" = 1.4; "1-ci qovluğu aç" dedikdən sonra "4-cü iş axışını aç" = 1.4 (son qovluq 5 dəqiqə yadda qalır); qovluq bilinmirsə "Hansı qovluqdakı?" soruşur
- Qovluğun statusu: "üçüncü qrupun statusunu təsdiqlənmiş et", "3-cü qovluğun hamısını müzakirəyə göndər" qovluqdakı (alt qovluqlar daxil) bütün diaqramları dəyişir; 3-dən çoxdursa təsdiq kartı
- "üçün" artıq "üç" sayılmır; "qovluqdakı" yer kimi başa düşülür
- Yoxlama: bu əmrlərin minlərlə yazılış variantı 100% düz
- 1.6.6-1.9.27-dəki hər şey də bu paketdədir

Tech: AiSidebar splitChain/planChain/runChain (all parts must be quick; confirm only last), quickMemo.lastGroup from actions (groupId / processId.groupNo); quickActions folder-relative item refs (holder gen/loc/abl or env.lastGroup, else ask pick), bulk status for a container (deep), caseOf -dakı = loc, NOT_NUMBER set; quickPlan split from runQuick.

## 1.9.27 (2026-12-22)
- Sürətli əmrlər kitabxanası böyüdü: 2 100-dən çox söz və ifadə (Azərbaycan dilində danışıq formaları, türkcə: klasör, dosya, kaydet, taşı; rusca; ingiliscə; çox səhv yazılışlar). Developer səhifəsində: əmr növü, söz sayı və təxmini cümlə forması sayı (real siyahı ilə milyonlarla; nümunə yoxlamada 97-100% düz)
- Yeni əmr növləri (AI-sız, dərhal):
  - panel: "tarixçəni aç", "öyrəndikləri", "limitlər", "dayan", "səsli söhbət", "hey gemini söndür / aç"
  - açıq diaqram: "geri al", "irəli al", "böyüt", "kiçilt", "növbəti addım", "əvvəlki addım"
  - ekran: "geri qayıt / geri qayıd", "irəli get", "səhifəni yenilə", "çap et", "linki kopyala", "ən yuxarı", "ən aşağı", "aşağı sürüşdür"
  - hesabat: "2-ci sətri təsdiqlənmiş et", "3 və 5-i mövcuddur et", "4-cü sətri statussuz et", sətri arxivə / silmək (təsdiqlə), "mövcud deyil olanları göstər", "statussuzları göstər", "hamısını göstər", "yeni sətir", "excel-dən idxal et", "hamısını təmizlə" (təsdiqlə)
  - dərhal cavablar: "neçə diaqram var", "3-cü qovluqda neçə diaqram var", "hüquq qovluğunda neçə diaqram var", "neçə təsdiqlənmiş diaqram var", "imzada olan neçə sənəd var", "saat neçədir", "bu gün nə tarixdir", "salam", "sağ ol", "nə edə bilərsən"
- Səs: Gemini danışarkən danışmağa başlasanız cavab dayanır və dərhal sizi dinləyir; "bitti", "vsyo", "bəsdir", "yetər" də söhbəti bağlayır
- Düzəlişlər: addı "Arxiv 2025" kimi rəqəmli yeni ad; "yerləşdirin" artıq "birləşdir" sayılmır; adında "əlaqələr" olan qovluq; sual cavabı yeni əmri udmur; boz (işləməyən) düymə üçün izah; "ləğv" diaqramda "Ləğv edilmiş" statusudur
- 1.6.6-1.9.26-dəki hər şey də bu paketdədir

Tech: quickInfo.js (counts from ctx/sectionData incl. status, time/date, greet/thanks/help/who), runs before matchAction; ACT.ui special "do" (print/back/forward/reload/scroll/key/copyLink) + undo/redo/zoom/newRow/importExcel; PANEL history/learn/usage/chat/stop/voice/wakeOn/wakeOff; MORE word block; hesabatIntent rows by order (update_rows/archive_rows/delete_rows/delete_all/archive_all/filter status/create_row); longestStatus; verbs: first letter, verbs beat nouns; OBJ per view; createFirst; Home ctx processes carry status; micListener.watchVoice + listenOnce({already, floor0}) for barge-in; isDone more words; quickCategories sentenceForms/wordCount; dev dry run shows info answers.

## 1.9.26 (2026-12-22)
- Developer səhifəsi, yeni bölmə "Sürətli əmrlər" (A dizaynı), Gemini funksiyalarının altında:
  - Sına: cümlə yazın, panelin nə edəcəyini görün (heç nə icra olunmur): hansı hissə (səhifə, əməliyyat, ekran), nə edəcək, dərhal / təsdiq kartı / soruşur, 0 token. Real siyahı üzərində sınanır (İş Axışları, Normativ Sənədlər, Şablonlar, Vəzifə Təlimatları seçilir)
  - Əmrlər: panelin AI-sız başa düşdüyü bütün əmrlər nümunələrlə, axtarışla; nümunəyə klik onu sınağa qoyur
  - Sözlər: hər söz siyahısı (bölmə adları, sil, köçür, qovluq, statuslar, düymələr, qısa adlar …): hazır sözlər boz, sizinkilər yaşıl (× ilə silinir); yeni söz əlavə edin; "söz axtar" hansı siyahıda olduğunu göstərir
  - Öz cümlələrim: bir cümləni panelin başa düşdüyü əmrə bağlayın ("qanunlar" → "normativ sənədləri aç"); əlavə etməzdən əvvəl ikinci cümləni başa düşüb-düşmədiyini göstərir
  - Hər dəyişiklik dərhal saxlanılır; açıq Gemini panelləri yeni sözləri dərhal götürür
- 1.6.6-1.9.25-dəki hər şey də bu paketdədir

Tech: components/quickCommands/ (QuickCommandsSection.jsx, quickCategories.js paths = matcher extras paths, quickCommands.css); dry run = matchPhrase > matchQuick > ACT.ui words > matchAction on the chosen page's real data (api.listProcesses / listSection via sectionModel). systemClient quickWords / saveQuickWords; AiSidebar reloads extras on mp-quick-words / mp-ai-features. quickActions exports ORDER.

## 1.9.25 (2026-12-22)
- Sürətli əmrlər çox genişləndi: dəyişiklik edən əmrlər də AI-sız, dərhal, 0 token:
  - qovluqlar: "Anbar adlı qrup yarat", "3 nömrəli qrupun içində Gömrük qrupu yarat", "3-cü qovluğun içində 5 qovluq yarat", "3-cü qrupun adını Logistika et", "3 nömrəli qrupu sil"
  - sıra və köçürmə: "3-ü 4-dən sonra qoy", "3-ü yuxarı qaldır", "11-i başa at", "2-ni sona köçür", "4.1-i 3-cü qrupa at", "3.1 qovluğunu ən üstə köçür"
  - diaqramlar: "4.1-i aç", "4.2-ni sil", "4.1 və 3.2-ni birləşdir", "3 qrupunda Mal qəbulu adlı diaqram yarat", "3.2-ni visio kimi endir", "3 qrupunu pdf yüklə"
  - status: "3.2-ni təsdiqlənmiş et", "3.3 müzakirədədir", "2.1 imzadadır", "4.1 mövcud deyil"
  - qovluğu adı ilə açmaq, səhv və qısa da olsa: "hüquq dep aç", "İT qovluğunu aç", "HR aç", "sətəm aç"; iki qovluğa uyğundursa "Hansı?" soruşur
  - Normativ Sənədlər, Şablonlar, Vəzifə Təlimatları: qovluq yarat / adlandır / köçür / sil, faylın statusu, adı, köçürmə, arxiv
  - açıq diaqram: "Kassa panelini əlavə et", "Sürücü panelinə Yükü qəbul et addımı əlavə et", "3-cü addımın mətnini … et", "3-cü addımı sil", "1-dən 2-yə ox çək", "səliqəyə sal", "yadda saxla", "pdf yüklə"
  - ekran: açıq pəncərə ("adı Logistika olsun", "saxla", "ləğv et"), şərh ("cavab yaz …", "həll olundu", "şərhi sil"), düymələr ("redaktə et", "baxış", "tam en", "təqdimat", "oxlar", "rəng seçimi", "paylaş"), axtarış ("gömrük axtar", "axtarışı təmizlə")
  - görünən hər şey adı ilə: "… aç / bas" (adı dəyişdirilmiş düymələr də); silmə və arxiv düymələrinə belə basılmır
  - çatışmayanı soruşur: "qrup yarat" → "Adı nə olsun?", "axtar" → "Nə axtarım?", növbəti cavabla edir
  - silmə, arxiv, birləşdirmə və çıxış təsdiq kartı ilə (səslə "bəli" / "xeyr")
- Səs: yeni keçid "Səs yalnız sürətli əmrlərlə" (açıq): əmr olmayan söz Gemini-yə getmir, cavab dərhal
- "Hey Gemini": Chrome-un səhv eşitdiyi formalar da tanınır ("hey Jimmy", "hey Germany", "a Gemini", "ay Gemini", "salam Gemini"); yalnız "Hey Gemini" deyiləndə dərhal salamlayıb dinləyir (3 s gözləmə və yazma çağırışı yoxdur); konsoldakı "no-speech" artıq xəta kimi yazılmır
- Səsin artıq sözü ("iş normativ sənədlərin hesabatını aç") əmri pozmur
- Normativ Sənədlər, Şablonlar, Vəzifə Təlimatları siyahısı Gemini-nin fayl əməliyyatlarından sonra özü yenilənir
- Developer: söz siyahısı üçün server yeri hazırdır (data/system/quick-words.json); onu göstərən və əlavə edən səhifə növbəti versiyada
- Konsolda yoxlama: localStorage "mp-quick-debug" = "1"
- 1.6.6-1.9.24-dəki hər şey də bu paketdədir

Tech: quick/quickActions.js (tokenizer with numbers/number words/Azerbaijani case endings, roles from ACT word lists, intents per view: list via ctx, section via listSection cache + sectionModel numbering, diagram, hesabat; asks + answerAsk), quick/quickUi.js (dialogs incl. .pdf-modal-card, ACT.ui buttons, search box, name-click with DANGER filter), quickCommands nameScore/bestName (prefix, initials, aliases) + setQuickExtras/matchPhrase, first-letter rule. AiSidebar.quickRoute order: ask answer > dev phrase > dialog > buttons > pages/panel > actions > screen > voiceQuick; confirmActions(actions, forced); no result-check look-back for quick msgs. New steps: Home set_status/open_group/close_group; fileActions folder_add/rename/move/delete + listSection; PdfList reloads on mp-files-changed. wakeWord: MISHEARD/isLoose after greeting, instant finishCatch when Chrome's final result has nothing after the name, capture 2000/1100 ms, restart 60 ms. Backend: services/quickWords.js, GET /api/ai/quick-words, GET/POST /api/system/quick-words; aiFeatures voiceQuick.

## 1.9.24 (2026-12-21)
- Sürətli əmrlər (Siri kimi): "normativ sənədləri aç", "opene normativ sendeler", "şablonların hesabatını aç", "əsas səhifəyə qayıt", "open templates", "открой шаблоны" kimi sadə əmrləri Gemini paneli özü dərhal başa düşür. Gemini çağırılmır, 0 token
- Səhvlər də başa düşülür: ə/ş/ç/ı/ö/ü/ğ yazılmasa da, sonluq səhv olsa da, hərf düşsə, artıq yazılsa, yeri dəyişsə (noramtiv, sendeler, vezfe, sabonlar), latın, ingilis və rus dilində
- Panel əmrləri də: "yeni söhbət", "canlını aç/bağla", "dərin aç/bağla", "paneli bağla"
- Sual və ya tapşırıq olanda ("normativ sənədlərdə nə var?", "diaqram yarat") əvvəlki kimi Gemini cavab verir
- Cavabın altında: "sürətli əmr · AI işlədilmədi · 0 token". Canlı açıqdırsa kursor menyuya gedib basır. İcazəsi olmayan bölmə açılmır
- Developer səhifəsi, Gemini funksiyaları: yeni "Sürətli əmrlər" keçidi (söndürülsə hər şey Gemini-yə gedir)
- 1.6.6-1.9.23-dəki hər şey də bu paketdədir

Tech: new folder frontend/src/components/ai/quick/ (quickWords.js = all word lists, add spellings there; quickCommands.js = plain/fold normalisation incl. Cyrillic, Damerau distance with ending tolerance, matchQuick). AiSidebar.send runs matchQuick before Gemini when no attachments and works('quick'); runQuick opens via openPage (+livePoint), checks canList/canHesabat, assistant msg quick:true (meta line, no regenerate). aiFeatures FEATURES/NO_BUTTON + 'quick'. Tested: 196 hand cases + 378 one-slip variants (377 ok), browser 0 /api/ai/chat calls.

## 1.9.23 (2026-12-21)
- Canlı açıqdırsa, Gemini səhifə açanda onun kursoru yuxarı menyudakı bölmə düyməsinə (və ya əsas səhifədəki kartına) gedir, "Gemini · Normativ Sənədlər açır" yazısı ilə basır, sonra səhifə açılır
- Söhbətdəki kartda "open_page" əvəzinə aydın yazı: "Səhifəni aç: Normativ Sənədlər"
- 1.6.6-1.9.22-dəki hər şey də bu paketdədir

Tech: HubBar tabs and SectionsHub tiles carry data-live="hub-<kind>"; pointTargets open_page -> that element; AiSidebar.offerActions points with livePoint (Canlı on) before openPage; aiActions.describeAction open_page via pageFor. Tested in Chromium: the live cursor marked [data-live="hub-pdfs"] and the page then opened; the card reads "Səhifəni aç: Normativ Sənədlər".

## 1.9.22 (2026-12-21)
- Gemini səhifə aça bilir: "normativ sənədləri aç", "şablonların hesabatını aç", "iş axışlarına keç", "əsas səhifəyə qayıt". Dərhal açılır (menyudan basmaq kimi), təsdiq pəncərəsi çıxmır. Əvvəl "keçid əməliyyatım yoxdur" deyirdi
- "Gemini funksiyaları" açarları artıq hamıya aiddir, developer daxil: məsələn "Hey Gemini" söndürüləndə developerin də mikrofonu dərhal boşalır (əvvəl developerdə dinləməyə davam edirdi). Söndürdüyünüzü yenə Developer səhifəsində geri açırsınız
- Vacib: yeniləməni quraşdırandan sonra açıq qalan admin pəncərələrini bir dəfə yeniləyin (Ctrl+F5). Köhnə pəncərə panelin əvvəlki versiyasında işləyir: orada açarlar yoxdur və "Hey Gemini" həmişə açıqdır (ona görə gizlətdiyiniz düymələr görünür, mikrofon işlək görünürdü). Yenilədikdən sonra açarlar dərhal çatır
- 1.6.6-1.9.21-dəki hər şey də bu paketdədir

Tech: ai/pageNav.js (open_page: home / is-axislari / normativ-senedler / sablonlar / vezife-telimatlari, hesabat: true; pushState + popstate like openDiagramPage); AiSidebar.offerActions runs open_page at once and offers the rest; aiSchema documents open_page; aiFeatures NEUTRAL includes open_page; featuresFor applies the saved switches to the developer too. Tested in Chromium: both requests opened the page without a confirm window; the developer's microphone stream and recogniser closed 2.5 s after switching "Hey Gemini" off; an admin's panel showed only Söhbət and Tarixçə with Öyrəndikləri / Model və istifadə hidden.

## 1.9.21 (2026-12-21)
- Gemini artıq Normativ Sənədlər, Şablonlar və Vəzifə Təlimatlarında da iş görə bilir (təsdiqlədikdən sonra, istənilən səhifədən):
  - söhbətə əlavə etdiyiniz faylı istədiyiniz qovluğa qoymaq ("Bu faylı Normativ Sənədlərə, X qovluğuna qoy")
  - faylı başqa qovluğa köçürmək, adını / alt başlığını dəyişmək, statusunu dəyişmək, arxivə göndərmək (silmir)
- Developer, "Gemini funksiyaları": yeni "Bölmələr" qrupu. Hər bölmə üçün iki açar: Oxuyur və Dəyişir (İş Axışları, Normativ Sənədlər, Şablonlar, Vəzifə Təlimatları, Hesabat cədvəlləri, Şərhlər). Dəyişir söndürülsə Gemini "Bunu edə bilmirəm: icazə yoxdur (developer söndürüb)" deyir və heç nə etmir; Oxuyur söndürülsə həmin bölməni görmür də. Əvvəlki "Diaqram yaratmaq və dəyişmək" = İş Axışları: Dəyişir, "Bütün bölmələri oxumaq" = digər bölmələrin Oxuyur açarları
- Açarlar adminlərə DƏRHAL çatır: developer dəyişən kimi adminin açıq panelində düymə yox olur (səhifəni yeniləmək lazım deyil). Adminin açıq olan gizlədilmiş bölməsi (məs. Model və istifadə) də bağlanır
- Qeyd: developer hesabında hər şey həmişə görünür; adminin nə gördüyünü yoxlamaq üçün admin hesabı ilə girin
- 1.6.6-1.9.20-dəki hər şey də bu paketdədir

Tech: aiFeatures: diagramsRead, pdfs/templates/jobs/hesabat Read+Write, commentsRead; a section not read is not written; legacy readAll=false closes the others; allowedActions() (file_* by section, hesabat row actions, other edits = actions; neutral open/export/read kept) with a note in the reply; offNote per section; canRead() used by aiRead catalog / search / readOne / diagramDetails; diagramsRead off strips the page context. aiSchema: file_add / file_move / file_rename / file_status / file_archive. Frontend: ai/fileActions.js (runs them via /api/{section} like the admin's clicks, attachments from the chat's stored files, describeFileAction for the confirm window); AiSidebar runs file actions page-free like Word; presence 'ai-features' broadcast -> mp-ai-features (instant); hidden open rail section closes. AiFeaturesSection: Bölmələr group (Oxuyur / Dəyişir). Tested in Chromium with a fake Gemini: file added to Normativ Sənədlər after confirming; with Dəyişir off the reply says there is no permission and nothing is offered; the developer's switch removed the admin's mic in 2.5 s without reload.

## 1.9.20 (2026-12-21)
- Developer, Sistem yeniləməsi: yeni "Gemini funksiyaları" bölməsi (A dizaynı). Hər funksiyanın iki açarı var:
  - İşləyir: söndürülsə funksiya adminlərdə yoxdur və server də onu rədd edir
  - Görünür: söndürülsə düyməsi adminlərdə görünmür, amma arxa planda işləyir (Canlı və Dərin həmişə açıq, model həmişə Avtomatik, "Hey Gemini" yenə dinləyir, səsli cavab yenə deyilir)
  - Funksiyalar: Gemini (hamısı), Fayl əlavə et, Diaqramın şəkli, Canlı, Dərin, Model seçimi, Səsli söhbət, "Hey Gemini", Səsli cavab, Diaqram yaratmaq və dəyişmək, Word sənədi, Bütün bölmələri oxumaq, Tarixçə, Öyrəndikləri, Model və istifadə
  - Dəyişiklik dərhal saxlanılır; adminlərdə ən gec 2 dəqiqəyə (və ya pəncərəyə qayıdanda) tətbiq olunur. Developer hamısını həmişə görür
- Geri al / İrəli al düzəldi: başqa tab və ya başqa istifadəçi eyni diaqramı yadda saxlayanda sizin geri alma tarixçəniz silinirdi (ona görə "limit" kimi görünürdü). İndi onların dəyişikliyi tarixçəyə bir addım kimi əlavə olunur və öz dəyişikliklərinizi geri ala bilirsiniz. Tarixçə 500 addımdır
- Developer diaqramı yadda saxlayanda başqalarında "Developer dəyişiklikləri yadda saxladı" yazısı artıq çıxmır: ekran səssizcə yenilənir (yadda saxlanmamış işiniz varsa xəbərdarlıq "Sistem" adı ilə qalır)
- Model menyusu yazı qutusunun içində açılır, sağdan kəsilmir
- 1.6.6-1.9.19-dakı hər şey də bu paketdədir

Tech: backend/services/aiFeatures.js (data/system/ai-features.json: FEATURES + show map, featuresFor(user): developer gets all, offNote for the prompt). routes/ai.js: GET /features; middleware refuses gemini off / limits / chats list / voice hear / speak / learn; chat forces thinking (off: low, hidden: high), model auto when off or hidden, strips attachments, filters actions / create_word_doc / read_data, skips the catalog. routes/system.js: GET/POST /ai-features. Frontend: AiHost loads features (focus, 2 min, mp-ai-features event), AiButton hides; AiSidebar works()/shown() for each button, rail, welcome tiles, paste / drop, wake, VoiceMode speakOn / showMute; components/aiFeatures/ (AiFeaturesSection.jsx, aiFeatures.css). Diagram.jsx: takeServerVersion({ keepHistory }) for others' saves, HISTORY_CAP 500, developer saves not announced. ai.css: .aip-menu anchored to .aip-box. Tested in Chromium: switches hide / keep working / refuse as set, developer keeps all; undo 6 of 6 after another tab's save (was 0), 8 of 8 normally; model menu inside the box.

## 1.9.19 (2026-12-21)
- Groq açarı (pulsuz): Developer, Sistem yeniləməsi, "Gemini səsi" bölməsində yeni "Səsi mətnə çevirmək (Groq Whisper, pulsuz)" qutusu. Açarı ora yapışdırın: yalnız bu serverdə saxlanılır, brauzerə geri göndərilmir, yeniləmə paketinə və GitHub-a düşmür. Səhv açarı Groq yoxlayıb rədd edir
- Danışdığınızı artıq ilk olaraq Groq Whisper (whisper-large-v3) Azərbaycan dilində yazır: sürətlidir və Gemini limitinə toxunmur. Groq olmasa, limitdə olsa və ya cavab verməsə, Gemini yazır
- Eyni açarla çat da Groq modellərini işlədə bilir: Gemini limitdə olanda cavab Groq modelindən gəlir (əvvəl xəta olurdu). Açarı "Sil" etsəniz, hər ikisindən çıxır
- 1.6.6-1.9.18-dəki hər şey də bu paketdədir

Tech: aiVoice: .mp-secrets/groq.json (mode 600) or GROQ_API_KEY; groqTranscribe (multipart to /openai/v1/audio/transcriptions, model whisper-large-v3 or GROQ_VOICE_MODEL, language az or GROQ_VOICE_LANGUAGE, prompt with panel words, Whisper noise phrases dropped); Groq rests 60 s on 429 / 5xx and Gemini writes meanwhile; the stored key is copied to process.env.GROQ_API_KEY for the chat (aiProvider.forgetCatalogue('groq') refreshes its model list). voiceSettings returns groq {hasKey, from, last4, model}; saveVoiceSettings {groqKey | groqRemove} checks the key on /openai/v1/models. UpdateCenter: Groq block. GROQ_API_BASE env (tests). Tested in Chromium with a fake Groq + Gemini: bad key refused, good key saved server-side only, speech written by Groq (az), Groq busy -> Gemini; chat sees and loses the key with Sil.

## 1.9.18 (2026-12-21)
- "Hey Gemini"-dən sonra fasilə verə bilərsiniz: səs yazısı istəyin başlamasını ~3 saniyə gözləyir (əvvəl "Gemini"-dən sonra dayananda yazı kəsilirdi və Gemini-yə yalnız "Gemini. Gemini." gedirdi)
- Yalnız ad tutulubsa ("Gemini"), bu istək kimi göndərilmir: halqa salamlayır və cümlənizi Azərbaycan dilində dinləyir. İstəyi Gemini özü yazır (Azərbaycan dilini başa düşür); ingilis dinləyicisi yalnız "Hey Gemini" sözünü tutmaq üçündür
- Səslə verilən suallara cavab tez gəlir: hər model ən çoxu 20 saniyə gözlənilir, bütün sual ən çoxu 45 saniyə. Limitdə olan (429) və ya cavab verməyən model növbəti suallarda ilk sınanmır (əvvəl "Nə edə bilərsən?" 2 dəqiqə çəkib xəta verdi)
- Konsoldakı "Hey Gemini" qeydləri sadələşdi: ingilis dinləyicisinin təxminləri artıq yazılmır, yalnız "Hey Gemini eşidildi" və "Gemini yazdı (Azərbaycan dili): …" görünür
- 1.6.6-1.9.17-dəki hər şey də bu paketdədir

Tech: wakeWord: captureFrom(minMs 3000, silenceMs 1500); the wake word is stripped repeatedly; a request under 3 letters = none (greet). aiProvider.askLLM: deadlineMs / attemptMs options; models that 429 rest 60 s, models that time out rest 120 s, resting models go last in the chain. routes/ai.js: context.voice -> thinking low, 45 s deadline, 20 s per model. Tested with a fake Gemini (hanging + 429 + working model: 20 s then 0 s) and in Chromium (name only -> greet -> Azerbaijani request; name + request in one breath).

## 1.9.17 (2026-12-21)
- Səsli söhbətdə "429 Too Many Requests" (Gemini limiti) düzəldi: hər Gemini modelinin öz limiti var. Bir model "çox sorğu" deyəndə həmin model Google-un dediyi müddət (adətən ~1 dəqiqə) dincəlir və səsi növbəti model yazır. Çat da artıq belə işləyir
- Bütün modellər limitdədirsə, aydın mesaj görünür: "Gemini-nin limiti doldu (çox sorğu). Bir dəqiqə sonra yenidən danışın; davam edərsə gündəlik pulsuz limit bitib"
- 1.9.16-dakı "Hey Gemini" (ingilis dinləyici + səsdən istək) və bütün əvvəlki dəyişikliklər (1.6.6-dan bəri) bu paketdədir

Tech: aiVoice.transcribe: 429 / 503 / quota messages -> the model rests for Google's retryDelay (10-600 s, default 60 s) and the next candidate is tried; resting models go last; clear 429 message when all are busy. Tested with a fake Gemini whose first model always answers 429: the next model wrote the text, the busy one was not asked again.

## 1.9.16 (2026-12-21)
- "Hey Gemini" indi ingilis dili dinləyicisi ilə tutulur: Chrome-un Azərbaycan dili tanıması "Hey" sözünü bilmirdi ("Hey Gemini"-ni "pəcimə" kimi yazırdı), ingilis dilində isə "Hey Gemini" dəqiq tanınır
- Bir nəfəsdə deyilən istək itmir: "Hey Gemini, Anbar qovluğunda mal qəbulu diaqramını yarat". Brauzer son bir neçə saniyəlik səsi yaddaşda saxlayır (8 saniyə, daim silinir, söz eşidilənə qədər heç yerə göndərilmir); "Hey Gemini" eşidiləndə həmin səs Gemini-yə göndərilir və istək Azərbaycan dilində düzgün yazılır. Yalnız "Hey Gemini" desəniz, salamlayıb dinləyir
- Halqa görünəndə yuxarıdakı Gemini düyməsinə bassanız halqa bağlanır
- Qeyd: səs yaddaşı səhifəyə ilk klikdən sonra işə düşür (Chrome qaydası). Səhifəyə heç klikləməmisinizsə, "Hey Gemini" yenə də işləyir, amma salamlayıb istəyi ayrıca dinləyir
- 1.6.6-1.9.15-dəki hər şey də bu paketdədir

Tech: voice/wakeAudio.js (second getUserMedia stream, 16 kHz AudioContext + ScriptProcessor rolling 8 s buffer, captureFrom(t - 2.5 s) until 1.3 s quiet or 12 s, 16-bit WAV, resumes on first pointerdown/keydown). wakeWord.js: LANGS en-US / en-GB; on wake the kept sound goes to /voice/hear and findWake() strips the wake word from Gemini's text; no buffer -> greet; catch timeout 16 s. VoiceMode waits up to 17 s for firstText. AiSidebar: open toggled while voice === 'popup' closes the ring (end earcon). Tested in Chromium with a fake English recogniser and fake microphone: ring opened, ~4 s WAV sent, request without the wake word reached the chat, "bəli" created the diagram, "sağ ol" closed, Gemini button closed the ring.

## 1.9.15 (2026-12-21)
- Gemini artıq panelin HƏR YERİNİ oxuya bilir, istənilən sualı verə bilərsiniz:
  - Normativ Sənədlər, Şablonlar, Vəzifə Təlimatları: siyahı, qovluq, status və faylların özünün mətni (PDF, Word .docx, Excel .xlsx). Skan edilmiş (şəkil) PDF-in mətni oxunmur, Gemini bunu düz deyir
  - Hər yerdə axtarış: "hansı sənəddə X yazılıb?" kimi suallarda Gemini fayl mətnlərində, diaqram addımlarında, hesabat cədvəllərində və şərhlərdə axtarır, sonra lazımi faylı açıb cavab verir və mənbəni adı ilə deyir
  - Hesabat cədvəlləri (4 bölmə), şərhlər (açıq / həll olunmuş), statuslar (səhifədə göründüyü adla)
  - Diaqram oxuyanda: statusu, qovluğu, addımların məlumat pəncərəsi (ümumi, ətraflı, risklər), rəngləri, şərhləri və hesabat sətri
  - Hər istifadəçi yalnız öz icazəsi olan bölmələri soruşa bilər (İstifadəçi rolunda bağlı bölmələr Gemini üçün də bağlıdır). Arxivdəki fayllar Gemini üçün yoxdur
  - Bu bölmələrdə Gemini yalnız oxuyur: fayl yaratmaq, dəyişmək, silmək hələ yoxdur
- "Səs tanınmadı: … model … is no longer available" xətası düzəldi: səsi mətnə çevirən model artıq sabit deyil. Google bir modeli bağlayanda növbəti model avtomatik götürülür və bağlı model bir daha sınanmır. Söhbətin özü də bağlı modeli bir dəfə görəndən sonra onu atlayır (hər mesajda boşuna gözləmir)
- "Hey Gemini" düzəlişləri: Chrome səhifə açılan an mikrofonu verməyəndə "Hey Gemini" əvvəl səssizcə sönürdü; indi növbəti kliklə yenidən dinləməyə başlayır. "Gemini" sözünün daha çox yazılışı tanınır (Cemini, Cəmini, Jemini, Ceminay, "ge mini", джемини), adi sözlər (gəmi, cəmi) və cümlənin ortasında "Gemini" çağırış sayılmır. Yoxlamaq üçün: brauzer konsolunda localStorage.setItem('mp-hey-debug','1') yazıb səhifəni yeniləyin: Chrome-un nə eşitdiyi konsolda görünür
- Yazı qutusu: düymələr dar paneldə də sığır (model düyməsi mikrofonun üstünə düşmür), Canlı / Dərin / model ikonları eyni ölçüdədir
- 1.6.6-1.9.14-dəki hər şey də bu paketdədir

Tech: backend/services/aiRead/ (index.js catalogText / readOne / search, sections.js lists, rights = app.js section() rules, comments via exported comments.sees, diagramDetails, statusName with labels.json renames; fileText.js PDF via frontend/public/vendor/pdfjs in Node with DOMMatrix/Path2D stand-ins, cache ai-brain/file-text/<sha1>.json; zipText.js docx/xlsx with zlib, no new packages). routes/ai.js: catalog in knowledge, read_data tool (3 per round, status events with kind), diagramDetails appended to read_diagram. aiSchema: read_data doc. aiVoice.transcribe: candidate list from listModels, refused (404 / "no longer available" …) models skipped; aiProvider: markRetired / isRetired, chain filters retired models. GEMINI_API_BASE env (optional, tests). wakeWord.js: fuzzy name match (edit distance 1 after ə→e, ı→i, c/ç/j→g, cyrillic), greeting or sentence start required, not-allowed waits for the next pointerdown/keydown instead of switching off, mp-hey-debug console log. ai.css: bar gap / chip padding / model chip ellipsis, one icon size. Tested: unit (catalog, pdf/docx/xlsx text, comments, search, viewer rights, diagram details), chat round trip with a fake Gemini (search -> read file -> answer with source; retired model skipped after one failover; voice skips the retired model), browser wake flow and refused-mic retry.

## 1.9.14 (2026-12-21)
- Gemini yazı qutusunun yeni görünüşü (A variantı): Canlı, Dərin və model düymələri haşiyəli düymələrdir, açıq olanda teal rəngə boyanır, hansının açıq olduğu dərhal görünür
- Fayl əlavə etmə və mikrofon yumru ikonlardır. Göndər düyməsi yazı olmayanda boz, yazı və ya fayl olanda teal olur
- Düymələr, onların yeri və işi dəyişməyib
- 1.6.6-1.9.13-dəki hər şey də bu paketdədir

Tech: ai.css only (1.9.14 block at the end): .aip-box radius 18, .aip-tool.toggle / .model as bordered 28 px chips (on: #e2f3f5 / #a8d9df / #0f5f6e), round .aip-tool icons, transparent .aip-voice, .aip-send #1F6F8B with a grey disabled state instead of opacity.

## 1.9.13 (2026-12-21)
- "Hey Gemini" artıq avtomatik açıqdır: heç nə yandırmağa ehtiyac yoxdur, panel açıq olanda "Hey Gemini" deyin. Səsli söhbət ekranındakı "Hey Gemini" düyməsi ilə söndürmək olur (hər brauzerdə ayrıca yadda qalır)
- İlk dəfə Chrome mikrofona icazə soruşur: "Allow" basın. İcazə verilməsə, "Hey Gemini" həmin brauzerdə özü sönür və bir daha soruşmur
- 1.6.6-1.9.12-dəki hər şey də bu paketdədir

Tech: wakeWord.wakeEnabled() is true unless localStorage mp-hey-gemini is '0' (switched off, or set by a refused microphone).

## 1.9.12 (2026-12-21)
- Səsli söhbətin yeni görünüşü: dörd nöqtənin yerinə teal-mavi qalın halqa. Dinləyəndə səsinizlə yumşaq əyilir, düşünəndə üstündə açıq rəngli hissə fırlanır, Gemini danışanda onun səsi ilə böyüyüb-kiçilir
- Səs effektləri: dinləməyə başlayanda iki qalxan not, eşidib düşünəndə bir yumşaq not, cavab başlayanda bir zərif not, söhbət bağlananda iki enən not
- "Hey Gemini": səsli söhbət ekranının yuxarısındakı "Hey Gemini" düyməsini bir dəfə yandırın. Sonra panel açıq olan istənilən səhifədə "Hey Gemini" deyin: ekranın sağ yuxarısında yalnız halqa görünür, səhifə qaralmır, Gemini paneli bağlı qalır. "Hey Gemini, Anbar qovluğunda mal qəbulu diaqramını yarat" kimi bir nəfəsdə desəniz, istək dərhal Gemini-yə gedir; yalnız "Hey Gemini" desəniz, salamlayıb dinləyir
- Təsdiq səslə: "bəli" / "xeyr". Halqaya toxunmaq Gemini danışanda onu susdurur, başqa vaxt bağlayır; Esc də bağlayır
- Avtomatik bağlanır: 30 saniyə heç kim danışmasa, və ya "bitdi", "sağ ol", "bu qədər" desəniz (Gemini "Yaxşı, sağ olun!" deyib bağlanır). Bu sözlər paneldəki səsli söhbəti də bitirir
- "Hey Gemini" hər brauzerdə ayrıca yadda qalır, əvvəlcə sönülüdür. Açıq olanda Chrome tab-da mikrofon işarəsi görünür. Sözü Chrome-un öz nitq tanıması tutur (kompüterdə internet lazımdır); söz eşidilənə qədər Gemini-yə heç nə göndərilmir
- Mikrofon işləyən ünvanda işləyir (https və ya Chrome-da "Insecure origins treated as secure" ayarı)
- 1.6.6-1.9.11-dəki hər şey də bu paketdədir

Tech: components/ai/voice/voiceRing.js (canvas ring: listen / think / speak / idle, thick band with two conic-gradient layers, no glow), earcons.js (Web Audio tones; listen earcon is awaited before recording so the VAD does not hear it), wakeWord.js (SpeechRecognition continuous + interim, az-AZ -> tr-TR -> en-US, fuzzy "gemini/cemini/…" match, rest of the sentence resolved within 4 s, restart with backoff, off on not-allowed; setting in localStorage mp-hey-gemini). VoiceMode: ring replaces the dots; popup variant (portal, only the ring at top right), firstText, handle() extracted, isDone() goodbye words, idleMs 30 s in popup. micListener: listenOnce idleMs option, isDone(). AiSidebar: voice = false | 'panel' | 'popup'; the popup is rendered also with the panel closed (keyed fragment child); wake listener runs while no voice chat is open. Tested in Chromium with a fake recogniser: wake with the panel closed, the request after the wake word sent, "bəli" created the diagram, "sağ ol" closed it, listening resumed; sounds played in order.

## 1.9.11 (2026-12-21)
- Səsli söhbətdə "Bu brauzer mikrofonu dəstəkləmir" xətası düzəldi. Səbəb: brauzerlər mikrofonu yalnız təhlükəsiz (https://) ünvanda verir, panel isə http://172.25.60.81 ilə açılırdı
- Panel indi https ilə də işləyir: https://172.25.60.81:4443. Köhnə http ünvanı əvvəlki kimi işləyir. Sertifikat ilk başlanğıcda avtomatik yaranır (10 il etibarlıdır), serverin bütün IP ünvanlarını əhatə edir
- Panel http ilə açılıbsa, mikrofona basanda Gemini izah edir və "Paneli https ilə aç" düyməsini göstərir
- İlk dəfə brauzer "bağlantı məxfi deyil" deyə bilər: "Ətraflı" və "davam et" seçin. Xəbərdarlıq heç görünməsin deyə Developer, Sistem yeniləməsi, "Gemini səsi" bölməsində "Sertifikatı yüklə (.crt)" var: IT onu kompüterlərə etibarlı kök sertifikat kimi quraşdıra bilər
- Server: firewall-da 4443 portunu açın. Başqa port üçün .env-də HTTPS_PORT=..., şirkətin öz sertifikatı üçün HTTPS_CERT=... və HTTPS_KEY=... (fayl yolları), əlavə domen adı üçün HTTPS_NAMES=... yazın. HTTPS_PORT=0 https-i söndürür
- 1.6.6-1.9.10-dakı hər şey də bu paketdədir

Tech: backend/services/tlsCert.js: pure-JS DER writer, self-signed RSA-2048 / SHA-256 cert with SAN (localhost, hostname, every IPv4, HTTPS_NAMES), stored in .mp-secrets/tls/ and remade when names/IPs change; HTTPS_CERT/HTTPS_KEY override. app.js starts https.createServer(tlsFiles(), app) on HTTPS_PORT (default 4443) beside the http listener; httpsState reports port/running/error. /api/ai/voice returns httpsPort; GET /api/system/tls/cert (developer) downloads the cert. VoiceMode: when !window.isSecureContext shows phase 'insecure' with a link to https://<host>:<port><path>; micListener throws a clear insecure-context error. UpdateCenter VoiceKeySection shows the https address, status and the cert download. Tested in Chromium: http page shows the https button; https page isSecureContext, greeting spoken and microphone recording sent; cert download is a valid PEM.

## 1.9.10 (2026-12-21)
- Developer: "Sistem yeniləməsi" pəncərəsində yeni "Gemini səsi (ElevenLabs)" bölməsi. ElevenLabs açarını buraya yazıb "Yadda saxla" basın: .env faylını açmağa və serveri yenidən başlatmağa ehtiyac yoxdur, səsli cavab dərhal işləyir
- Açar yalnız serverdə saxlanılır: yenidən göstərilmir (yalnız son 4 simvolu), yeniləmə paketinə və GitHub-a düşmür. "Dəyiş" ilə yenisini yazmaq, "Sil" ilə silmək olur. İstəyə görə səs ID-si (başqa ElevenLabs səsi) də yazılır
- Saxlayanda açar ElevenLabs-də yoxlanılır: qəbul olunmayan açar saxlanmır. Bölmə bu ay işlənən və qalan simvolları, limitin yenilənmə tarixini göstərir (açara "User: Read" icazəsi verilibsə)
- .env-dəki ELEVENLABS_API_KEY də işləyir; ikisi də varsa paneldəki açar keçərlidir
- 1.6.6-1.9.9-dakı hər şey də bu paketdədir

Tech: aiVoice.js: key from .mp-secrets/elevenlabs.json (mode 600) or ELEVENLABS_API_KEY; voiceSettings() (hasKey, last4, voiceId, usage from /v1/user/subscription, 60 s cache), saveVoiceSettings({key, voiceId, remove}) validates the key against ElevenLabs. routes/system.js (developer): GET /api/system/voice, POST /api/system/voice/config. UpdateCenter.jsx: VoiceKeySection (same layout as GithubSection). Tested: saved key stays on the server, GET never returns it, /api/ai/voice speak:true right after saving.

## 1.9.9 (2026-12-21)
- Gemini ilə səsli söhbət: göndər düyməsinin yanındakı mikrofona basın. Gemini özü salamlayır ("Salam! Sizə necə kömək edə bilərəm?"), sonra sizi dinləyir. Danışın: susanda səsiniz yazıya çevrilir və yazılı mesaj kimi icra olunur (diaqram qurmaq, açmaq, köçürmək…). Gemini cavabı səslə deyir
- Təsdiq də səslə: Gemini "Təsdiq edirsiniz?" soruşanda "bəli" deyin, əməliyyat icra olunur və nəticəni səslə deyir; "xeyr" desəniz ləğv olunur
- Səsli ekran bütün Gemini panelini tutur: ortada dörd nöqtə sizin səsinizlə (dinləyəndə) və Gemini-nin səsi ilə (danışanda) hərəkət edir, düşünəndə yavaş nəfəs alır. Aşağıda mikrofonu dayandırmaq və söhbəti bitirmək düymələri, yuxarıda səsli cavabı söndürmək (yalnız yazı) düyməsi
- 25 saniyə heç kim danışmasa, səsli söhbət gözləyir: davam etmək üçün nöqtələrə toxunun. Gemini danışanda nöqtələrə toxunmaq onu dayandırır
- Səsli rejimdə Gemini cavabı qısa, danışıq dilində yazır (siyahı, cədvəl yox); hərəkətlər yenə eyni təsdiq pəncərəsi ilə gedir
- Quraşdırma: səsin tanınması mövcud GEMINI_API_KEY ilə işləyir. Səsli cavab üçün serverin .env faylına ELEVENLABS_API_KEY=... əlavə edin (istəyə görə ELEVENLABS_VOICE_ID). Açar yoxdursa və ya ElevenLabs-in aylıq simvolları bitibsə, söhbət davam edir, cavablar yazı ilə görünür
- 1.6.6-1.9.8-dəki hər şey də bu paketdədir

Tech: backend/services/aiVoice.js (transcribe: Gemini flash generateContent with inlineData audio, temperature 0; speak: ElevenLabs /v1/text-to-speech/{voice} eleven_v3, mp3_44100_64, language_code az with fallback, spokenText strips markdown and caps 700 chars; codes nokey / quota). routes/ai.js: GET /api/ai/voice, POST /voice/hear (raw audio <= 15 MB), POST /voice/speak; context.voice adds a short-spoken-reply rule to the system prompt. Frontend components/ai/voice/: micListener.js (shared getUserMedia, MediaRecorder, RMS VAD with room-noise floor, 1.3 s silence end, 25 s idle, yesNo), VoiceMode.jsx (greeting, listen -> hear -> send -> wait reply / confirm window -> say loop, speaking meter via MediaElementSource, four dots driven by requestAnimationFrame), voice.css. AiSidebar: .aip-voice toggle beside Send, VoiceMode covers .aip-main, runTurn passes ctx.voice. Tested in Chromium with a fake microphone: greeting, request heard, reply spoken with "Təsdiq edirsiniz?", "bəli" created the diagram, result spoken; no page errors.

## 1.9.8 (2026-12-21)
- "Canlı" rejimi: fayldan (Visio, JSON, Excel) qurulan diaqram artıq birdən görünmür, canlı pəncərədə addım-addım, oxları ilə qurulur və yalnız sonra təsdiq pəncərəsi açılır. Visio / JSON faylında əvvəl canlı pəncərə ümumiyyətlə açılmırdı
- Gemini diaqram yaradanda (və ya birləşdirəndə) "Diaqram yaradıldı" sətrinin altında "Diaqramı aç" düyməsi var: başqa səhifəyə keçəndən sonra da söhbətdən bir kliklə həmin diaqrama qayıdırsınız
- Söhbətə əlavə etdiyiniz faylın (Excel, Visio, PDF, Word…) özü serverdə saxlanılır: mesajınızdakı fayl kartında yükləmə düyməsi var, fayl istənilən vaxt, istənilən kompüterdən yenidən yüklənir. Kartda faylın növü (XLSX, VSDX…) artıq "FAYL" kimi itmir
- GitHub-a göndərmə: "You have exceeded a secondary rate limit" xətası düzəldi. Mətn faylları ayrı-ayrı yox, bir neçə böyük sorğu ilə göndərilir (yüzlərlə sorğu əvəzinə bir neçə), şəkil/şrift faylları bir-bir, fasilə ilə. GitHub yenə "gözləyin" desə, panel özü gözləyir ("GitHub limiti: N saniyə gözlənilir") və davam edir. Bu xəta artıq "token icazəsi" kimi göstərilmir
- 1.6.6-1.9.7-dəki hər şey də bu paketdədir

Tech: AiSidebar: liveBus 'ready' {diagram,title,groupId} for actions that carry a.diagram (runTurn end + offerImport, which also emits 'turn' / 'end'); LiveStage reveals spec.ready nodes in x/y order at their final positions. Home runActions log lines may be { text, open:{id,title} } (create_diagram, merge_diagrams) -> sysMsg.opens -> "Diaqramı aç" (history.pushState + popstate, App restores from URL). addFiles saves the original via aiApi.saveOutput -> att.stored (kept by slimForStorage with ext); AttachmentChip shows .aip-chip-dl on sent messages. githubPush: ghRetry (secondary rate limit -> wait retry-after / reset, 30 s-10 min, up to 5x, progress shows the wait), text files inline as tree `content` (trees <= ~3 MB / 400 entries), binaries one blob per second; 403 rate limit no longer reported as a token problem. Tested: fake GitHub (rate limit once -> waits, commit OK; 353 files -> 4 tree writes + binaries), browser (live 9/9 shown before confirm, open button -> /is-axislari/100, attached xlsx downloads byte-identical).

## 1.9.7 (2026-12-18)
- Bir diaqramda bir-birinə bağlı olmayan iki (və ya daha çox) axın olanda (məs. "Beynəlxalq yükdaşıma ... ixrac": təklif hissəsi 1.1-13 və əməliyyatlar hissəsi A.1, 14-32) axınlar artıq bir-birinin içinə qarışmır: birincisi bitir, ikincisi ondan sonra başlayır (sizin əl ilə çəkdiyiniz kimi). Bu xəritədə kəsişən oxlar 16-dan 5-ə endi
- Heç nəyin daxil olmadığı başlanğıc zəncir (ikinci, üçüncü başlanğıc addımı) apardığı addımın yanında durur, birinci sütunda uzaq oxla qalmır
- 1.6.6-1.9.6-dəki hər şey də bu paketdədir

Tech: elkLayout.flowColumnsOnce: feeder groups (one way out, fed only by feeders) move to just before their target; weakly connected components of the group graph get consecutive column ranges in reading order (no interleaving). columnGroups takes opts (maxSpan), ELK thoroughness / model-order switches for experiments (defaults unchanged). Lab: 13 HR/ALM maps unchanged (83-90% column); bx77/175 crossings 16 -> 5.

## 1.9.6 (2026-12-18)
- Arxivdəki və silinmiş diaqramlar Gemini üçün artıq yoxdur: Gemini onları görmür, oxumur, nümunə kimi götürmür, oxşar diaqram qurarkən onlardan köçürmür
- Arxivdə eyni adlı diaqram olanda "Bu diaqram artıq var" sualı çıxmır: yeni diaqram heç vaxt olmamış kimi dərhal qurulur. Arxivdəki köhnə diaqrama toxunulmur, Arxiv səhifəsində qalır
- "Bu diaqram artıq var" sualı yalnız eyni adlı diaqram eyni qovluqda (siyahıda) olanda çıxır
- Gemini-nin yaddaşı (AI beyni) arxivə köçən diaqramı dərhal unudur, arxivdən geri qaytarılanı yenidən oxuyur
- 1.6.6-1.9.5-dəki hər şey də bu paketdədir

Tech: Home.jsx no longer sends context.archived; aiActions title lookup = live processes only; AiSidebar.findDuplicates pool = live processes only. aiLearn: learnAll indexes only home.processes (not every file in items/), new liveDiagramIds() gates findExamples / findSources / readFlow / readDiagramCompact (read_diagram tool). aiBrain: learnDiagram reads only live ids; learnStructure marks non-live records removed and re-queues restored ones. aiSchema: archive is invisible to Gemini, unarchive_diagram / delete_archived removed from the action list, duplicate rule ignores the archive.

## 1.9.5 (2026-12-18)
- Gemini-nin qurduğu bütün diaqramlar (Visio, Excel, JSON, PDF faylından və ya mətndən), "Yenidən yerləşdir" və "Oxları səliqəyə sal" artıq iki hazır yerləşdirmə mühərriki ilə işləyir: ELK (axın sütunları) və libavoid (oxların marşrutu, draw.io-nun istifadə etdiyi)
- Yerləşmə qaydaları sizin əl ilə çəkdiyiniz 18 diaqramdan çıxarılıb və hər birində yoxlanılıb: eyni paneldə ardıcıl addımlar bir sütunda alt-alta (ən çox 3), sonra növbəti sütun panelin əsas xəttindən davam edir; aşağı paneldəki addıma ötürmə düz aşağı gedir; qərarın dərhal bitən qolu (son, və ya başqa paneldə bir addım) qərarın düz altında və ya üstündə durur; qərarın yan yolu bir sətir aşağıda yan-yana gedir; qərar və son addım yeni sütundan başlayır
- Oxlar: növbəti sütuna sağdan sola, sütunun içində aşağıdan yuxarıya; qərardan aşağı gedən qol romb ucundan çıxır. Yan-yana oxlar arasında boşluq qalır, oxlar addımların üstündən keçmir
- Paneldən çıxarılmış Visio faylı geri yüklənəndə panellər, addım nömrələri, oxlar və Bəli/Xeyr yazıları tam bərpa olunur, hissələrə bölünmüş səhifələr yenidən bir diaqram olur (əvvəl panel adları addım kimi oxunurdu)
- 1.6.6-1.9.4-dəki hər şey də bu paketdədir

Tech: components/ai/elkLayout.js (ELK layered for flow columns: columnGroups = learned stacking rules, flowOrder = DFS back edges + Kahn; rows per lane from stacks, detours one row under; sides) + components/ai/avoidRoute.js (libavoid-js 0.5.0 orthogonal router, pins non-exclusive, writes s/e/so/eo/offFor/via). Vendored: src/vendor/elk (elkjs 0.12.2, EPL-2.0), src/vendor/libavoid (LGPL-2.1, wasm). tidyLayout.tidyDiagram / laidOutForAction are async; callers updated (createDiagram, Diagram.jsx generate/relayout/tidy_edges, AiActionPopup preview, aiAttachments, pageBuild, AdminPanel Oxlar). DiagramCanvas honours so/eo/offFor. Import: classify.js knows the panel's own export ("Panel: X" = lane, "Panel adı: X" skipped), mergePages pairs lettered off-page markers by letter and joins only pages of the same "(səhifə k / n)" title. Lab (dev only): strip the hand-made JSONs to Gemini input, lay out, score column / line / sides vs the original: HR+ALM 86-90% column, 93-95% line; all 14 exported Visio maps round-trip 100% (ids, arrows, lanes, labels).

## 1.9.4 (2026-12-18)
- Redaktə rejimində də diaqramı sürükləyib hərəkət etdirmək olur, seçim pozulmadan. Boş yerdə basıb dərhal sürükləyəndə əvvəlki kimi seçim çərçivəsi çəkilir. Basıb bir an saxlayanda (kursor ələ çevrilir), sonra sürükləyəndə görünüş hərəkət edir
- Görünüşü hərəkət etdirməyin başqa yolları da var: Space basılı saxlayıb sürükləmək, orta düymə (təkər) ilə sürükləmək, sağ düymə ilə sürükləmək. Sağ düyməni tərpətmədən basanda əvvəlki kimi "Bura əlavə et" menyusu açılır
- Seçim çərçivəsi artıq diaqramdan kənara çıxanda bağlanmır: siçan diaqramın altındakı və ya yanındakı boş sahəyə keçsə də çərçivə davam edir
- Seçim çərçivəsini diaqramın altındakı və ya yanındakı boş sahədən də başlatmaq olur (kiçildilmiş görünüşdə)
- Baxış rejimində sürükləmə əvvəlki kimidir
- 1.6.6-1.9.3-dəki hər şey də bu paketdədir

Tech: DiagramCanvas: pressEmpty (move >= 4px before 350 ms = marquee, still for 350 ms = pan), startPan for Space / middle (onMouseDownCapture) / right button (menu waits for the release: rightRef, noMenuRef), marquee follows window mousemove / mouseup (canvas onMouseUp / onMouseLeave skip while it is open), the scroll container's own mousedown starts the same press outside the canvas; Space handled only while the pointer is over the diagram (overRef). styles.css body.canvas-space grab cursor.

## 1.9.3 (2026-12-18)
- Fiqurun mətnini redaktə edəndə mətn artıq bütün fiqurlarda görünür. Əvvəl romb, sənəd, verilənlər bazası, sənədlər yığını, çıxarış, daxili yaddaş və s. fiqurlarda yazı qutusu fiqurun şəklinin altında qalırdı, mətn boş görünürdü
- Yazı qutusu fiqurun içində qalır: mətnin öz eni qədərdir, hündürlüyü yazdıqca artır (romb və üçbucaqda bütün fiquru örtmür)
- Seçilmiş əyri və uclu fiqurların arxasında görünən kvadrat kölgə götürüldü
- Normativ Sənədlər, Şablonlar və Vəzifə Təlimatları səhifələrinin başlığında da "ABŞERON LOGİSTİKA MƏRKƏZİ" yazılır (İş Axışları kimi)
- 1.6.6-1.9.2-dəki hər şey də bu paketdədir

Tech: styles.css `.node .node-text-edit { position: relative; z-index: 4 }` (was under `.shape-svg`), diamond / extract box `flex: 0 0 auto`, `.node.editable.svg-shape.selected` box-shadow none. DiagramCanvas: textarea rows=1 + ref auto-height; on SVG shapes width = the .text width at edit start (editBoxW). pdfs/PdfList.jsx home-title gets the org_title line. Tested all 21 shapes x Tam / Stroke.

## 1.9.2 (2026-12-18)
- Sol altdakı (i) statistikası: admin və developer görür, yalnız İstifadəçi hesabları görmür (1.9.1-də səhvən yalnız developer görürdü)
- 1.6.6-1.9.1-dəki hər şey də bu paketdədir

Tech: hubBar/HubBar.jsx seesStats(): dev or role !== 'viewer'.

## 1.9.1 (2026-12-18)
- Developer "@ad" ilə yazılmış şəxsi şərhləri də görür (əvvəl yalnız yazan və adı çəkilənlər görürdü). Başqaları üçün heç nə dəyişmir: şəxsi şərhi yenə yalnız yazan və adı çəkilən şəxslər görür
- Sol altdakı (i) statistikası yalnız developer-ə görünür; digər istifadəçilər onu görmür (1.9.2-də düzəldi: admin də görür)
- 1.6.6-1.9.0-dakı hər şey də bu paketdədir

Tech: routes/comments.js `sees`: user.dev -> true (section access still checked first). hubBar/HubBar.jsx renders HubStats only when localStorage dev = '1'.

## 1.9.0 (2026-12-18)
- Diaqramın "Paylaş" panelinə Visio əlavə olundu: "Visio (.vsdx) yüklə", səhifə seçimi ilə ("Bütöv" = hamısı bir səhifədə, "Səhifələrə böl" = çap kimi ayrı Visio səhifələri)
- Sol altdakı (i) statistikası artıq yalnız olduğunuz bölməni göstərir (İş Axışları səhifəsində yalnız İş Axışları, Normativ Sənədlərdə yalnız Normativ Sənədlər və s.), dördünü birdən yox
- 1.6.6-1.8.50-dəki hər şey də bu paketdədir

Tech: AdminPanel ExportSection: Visio block (visioSplit, diagramToVsdx + downloadBlob). hubStats/HubStats.jsx: shownSections(current) loads and shows only the current section (per-section cache). Version 1.9.0 (1.8.6 already used on 2026-12-14 and sorts before 1.8.50).

## 1.8.50 (2026-12-18)
- Visio faylında fiqurlar artıq əsl Visio fiqurlarıdır: Process, Decision, Data, Document, Terminator, Predefined process, Off-page reference və s. (Visio-nun öz flowchart adları ilə). Fiquru böyüdüb kiçiltdikdə forması qorunur, hər tərəfin ortasında bağlanma nöqtəsi var
- Oxlar Visio-nun "Dynamic connector" xəttidir və hər iki fiqura yapışıb: Visio-da fiquru tərpədəndə ox da onunla gedir. Ox seçiləndə yalnız ox seçilir (əvvəl böyük düzbucaqlı seçilirdi). Ox yazıları oxun üstündədir
- Uzun diaqram çap kimi ayrı Visio səhifələrinə bölünür ("Çap kimi səhifələrə böl"), və ya istəsəniz hamısı bir səhifədə ("Hər diaqram bir səhifədə"). Yükləmə pəncərəsində seçilir
- Bölünəndə başqa səhifəyə gedən ox Visio-nun "Off-page reference" fiquruna gəlir, növbəti səhifədə eyni hərfli (A, B, ...) fiqurdan davam edir. Başlıqda "(səhifə 1 / 3)" yazılır
- Panellərin sol zolağı tətbiqdəki kimidir: rəngli dolu zolaq, ağ yazı, hər səhifədə təkrarlanır
- 1.6.6-1.8.40-dakı hər şey də bu paketdədir

Tech: export/vsdxMasters.js (MASTERS: geometry rows as Width/Height formulas, evalF for V values, 4-point Connection section); vsdxWriter writes visio/masters (masters.xml + masterN.xml + rels, page -> master rels), boxes are `<Shape Master=..>` with full geometry (F + V), arrows are 1-D Dynamic connector instances (_WALKGLUE / _XFTRIGGER, local-frame route, TxtPin label) glued with page `<Connects>`; diagramPages(process, {split}) cuts like Çap et, off-page markers glued too. GroupExportDialog visioSplit; export_diagram passes split / onePage. Version 1.8.50 (not 1.8.5: 1.8.5 sorts before 1.8.40).

## 1.8.40 (2026-12-18)
- "Canlı" açıq olanda Gemini-nin kursoru hər təsdiqlənmiş əməliyyatdan əvvəl insan kimi hərəkət edir: düyməyə və ya sətrə gedir, üzərində bir an dayanır, klikləyir (klik halqası), sonra əməliyyat icra olunur. Məsələn arxivləmə: əvvəl diaqramın sətri, sonra "Arxivə köçür" düyməsi; hesabat: "İş axışların hesabatı" kartı; qovluğu yüklə: qovluğun "Yüklə" düyməsi
- Kursor robot kimi deyil: yolu bir az əyilir, sürətlənib yavaşlayır, uzaq yer daha uzun çəkir, hədəfi bir neçə piksel keçib geri oturur; canlı qurmanın standart sürəti də sakitləşdi (2x / 4x qalır)
- Gemini siyahıda bir diaqramı yükləyə bilir: "4.2-ni visio fayl olaraq ver" (əvvəl "Naməlum əməliyyat: export_diagram"); diaqram nömrəsi, linki və ya adı ilə
- "İş axışlarının hesabatını aç" artıq hesabatı açır (əvvəl səhvən "Arxivi aç" təklif olunub "Naməlum əməliyyat" yazılırdı); siyahıda "arxivi aç" diaqram arxivini açır
- Mesajda diaqram linki varsa (".../is-axislari/172") Gemini məhz o diaqramla işləyir
- Diaqram səhifəsində "qovluğu yüklə" deyiləndə aydın izah verilir
- 1.6.6-1.8.39-dakı hər şey də bu paketdədir

Tech: live/humanCursor.js (rAF, quadratic path with random bend, ease in-out, Fitts-like duration, overshoot + settle), live/pointTargets.js (action -> selectors), liveBus.livePoint; LiveStage pointAt / showFly / begin use it, TICK 1150. AiSidebar confirmActions awaits livePoint before runActions; withNamedFolder applies /is-axislari/<id> links. Home: export_diagram (id / processNo / title), open_sheets, open_archive; ArchiveSection data-live="archive". Diagram: export_diagram for another id, export_folder message. aiSchema: open_sheets, open_archive, export_diagram on the list, link = processId.

## 1.8.39 (2026-12-18)
- Gemini-ni canlı izləyin: Gemini panelinin yazı qutusundakı "Canlı" düyməsini açın. Gemini diaqram qurmağa başlayan kimi onun mavi kursoru (hamının istifadə etdiyi eyni kursor və ad) əvvəl siyahıda qovluğa gedir, qovluğu işarələyir, sonra açılan canlı pəncərədə hər addımı Gemini yazan kimi qoyur, hər oxu iki addımı da olan kimi çəkir ("Gemini · 3.2 addımını qoyur", "Gemini · 3 → 3.1 oxunu çəkir"). Bu təkrar oynatma deyil: Gemini nə qədər yazıbsa, o qədəri görünür
- Aşağıdakı zolaq: neçə addım göstərilib, Dayandır / Davam et, sürət 1x / 2x / 4x, "Sona keç" (hamısını dərhal göstər). PDF səhifə-səhifə qurulanda hər səhifə canlı görünür ("Səhifə 2/4 · qurulur / şəkli ilə yoxlanılır"), sonda birləşmiş diaqram
- Təsdiq pəncərəsi canlı pəncərə hamısını göstərənə qədər (və ya "Sona keç" / bağla basılana qədər) gözləyir, qurulan diaqramın üstünü örtmür. Diaqram yenə yalnız təsdiq edəndə yaranır
- "Canlı" bağlıdırsa hər şey əvvəlki kimidir
- 1.6.6-1.8.38-dəki hər şey də bu paketdədir

Tech: new folder `components/ai/live/`: streamSpec.js (readLiveSpec: finished lanes / nodes / edges out of the partial JSON stream), liveBus.js (events between AiSidebar and the stage, liveBusy), LiveStage.jsx + live.css (DiagramCanvas at 72%, one reveal per tick, cursor = PresenceLayer's .pr-cursor/.pr-arrow/.pr-name in #1a73e8, folder fly to [data-sel="g:id"]). AiSidebar: `live` toggle (localStorage alm-ai-live), turn / raw / reset / end / final events, offerActions waits for 'shown' / 'stageClosed'. pageBuild: onLive page / pageRaw / pageDone. AiHost mounts LiveStage.

## 1.8.38 (2026-12-18)
- Qovluğun "Yüklə" menyusuna "Visio olaraq yüklə" əlavə olundu: seçilən diaqramlar bir Visio faylında (.vsdx), hər diaqram ayrı səhifədə. Panellər (döndərilmiş adları ilə), bütün formalar, Tam / Stroke / Kəsik, addım nömrələri və mətnlər, oxlar (ekrandakı yolla, ox ucları, kəsik xətlər, ox yazıları) fayla düşür. Yükləmə pəncərəsində də PDF / JSON / Visio seçimi var
- Gemini yükləmələri menyunun özü ilə edir: "3-cü qovluğu PDF yüklə", "anbar qovluğunu visio kimi endir" deyəndə eyni yükləmə pəncərəsi həmin formatla açılır; "word / excel olaraq yüklə" deyəndə qovluğun hazır hesabatı yüklənir. Açıq diaqramda "bunu pdf / json / visio yüklə" diaqramın öz yükləmələrini işlədir. Qovluq nömrə və ya adla deyilə bilər
- "Word olaraq yüklə" artıq Gemini-nin özünün Word sənədi yazmasına səbəb olmur; Word sənədi yalnız "word hazırla / yaz" deyəndə yazılır
- 1.6.6-1.8.37-dəki hər şey də bu paketdədir

Tech: new `components/export/vsdxWriter.js` (diagramsToVsdx / diagramToVsdx: OPC package with document, pages, windows, docProps; plain shapes with own geometry, pill arcs, text insets for slanted shapes; arrows from edgeGeometry `points`, which DiagramCanvas now returns). GroupExportDialog `visio` format; Home menu item; Gemini `export_folder` (Home: same dialog for pdf/json/visio, exportGroupHesabat for excel/word; folder by id / groupNo / name) and `export_diagram` (Diagram: exportDiagramToPdf / exportDiagramToJson / diagramToVsdx). routes/ai.js `downloadAsk` keeps download requests out of the Word flow.

## 1.8.37 (2026-12-17)
- "Bura əlavə et" menyusu (diaqramda boş yerə sağ klik) başlığından tutub sürüşdürülür; hündürlüyü məhduddur (ekranı örtmür), formalar menyunun içində sürüşür
- Addımın menyusunda (Node #…) formalar 3 sütunda, "Bura əlavə et" kimi; addım menyularının hamısı məhdud hündürlükdə və içində sürüşür
- Düzəliş: seçilmiş "Tam" (dolu) addımın seçim çərçivəsi görünmürdü (çərçivə qutunun rəngində idi). İndi çərçivə bütün formalarda qutudan 4 px kənarda çəkilir, künc tutacaqları çərçivənin küncündədir
- 1.6.6-1.8.36-dakı hər şey də bu paketdədir

Tech: CanvasAddMenu `startDrag` on the title row, maxHeight min(460, vh-20), `.cam-grid` scrolls; SelectionMenu FLYOUT_MAX_H 460; menus.css `.sm-tiles` 3 columns; styles.css `.sel-frame` inset -4px and resize handles moved to the frame corners.

## 1.8.36 (2026-12-17)
- Yeni yerləşmə: Gemini-yə göndərilən Visio faylı və səhifə-səhifə qurulan PDF artıq səliqəli düzülür: addımlar axın sırası ilə soldan sağa sütunlara, hər biri öz panelində, əvvəlki addımla bir səviyyədə; data blokları öz addımının altında. Nömrələr, mətnlər, formalar və bağlantılar fayldakı kimi qalır. Əvvəl Visio səhifələrinin yeri olduğu kimi götürülürdü və birləşən səhifələrdə oxlar uzun dolama yolla gedirdi
- Gemini-yə "səliqəyə sal" desəniz açıq diaqram eyni qaydada düzülür, oxlar yenidən çəkilir (Ctrl+Z geri qaytarır)
- Oxlar bir-birinin üstündən və yanından keçmir: geniş boşluqlarda oxlar 18 px aralıqla yan-yana gedir, sütunlar və sətirlər arasında oxlar üçün daha çox yer var
- Gemini panelində yazı qutusunun altındakı "Enter — göndər · Shift+Enter…" yazısı götürüldü
- 1.6.6-1.8.35-dəki hər şey də bu paketdədir

Tech: new `import/laneLayout.js` (layoutLanes: back edges by DFS in reading order, longest-path columns over all lanes, data blocks hang under their step, median row ordering, column/row coordinates; maxGraph SwimlaneLayout was tried headless and rejected: it ranks each lane separately) and `components/ai/tidyLayout.js` (layout + portsFor + chooseSides). Used in aiAttachments.processDiagramFile, pageBuild after mergePages and Diagram `relayout`. aiRoute: TRACK 18 with up to 4 tracks a side in wide gaps, OVERLAP 6 under 10 px, NEAR 2.5.

## 1.8.35 (2026-12-17)
- Düzəliş: Gemini-də "Ayrı pəncərə" düyməsi paneli bağlamış kimi görünürdü: əvvəllər yadda qalmış pəncərə yeri ekrandan kənarda olanda pəncərə görünmürdü. İndi pəncərə həmişə tam ekranın içində açılır, ekran ölçüsü dəyişəndə də içəridə qalır
- Başlanğıc ekranındakı "Qovluğu nömrəsi və ya adı ilə deyin…" yazısı götürüldü; "Köçür / ad dəyiş" kartının alt yazısı qısaldıldı
- 1.6.6-1.8.34-dəki hər şey də bu paketdədir

Tech: AiSidebar `onScreen(geom)` on dock -> float and on window resize while floating; welcome hint removed.

## 1.8.34 (2026-12-17)
- Gemini paneli: "Yeni söhbət" düyməsi sol zolaqda loqonun altına, pəncərə düymələri (ayrı pəncərə / tam ekran / yana bərkit) zolağın aşağısına köçdü; başlıqda yalnız ad və yuxarı sağda bağla düyməsi qaldı
- 1.6.6-1.8.33-dəki hər şey də bu paketdədir

Tech: AiSidebar rail: new chat under `.aip-mark`, window-mode buttons in `.aip-rail-bottom`; header tools = close only.

## 1.8.33 (2026-12-17)
- Gemini panelində tablar solda ikon zolağındadır (dizayn C): Söhbət, Tarixçə, Öyrəndikləri, Model və istifadə. Açılan tab bütün paneli tutur, başlıqda onun adı görünür; bağla düyməsi yuxarı sağdadır
- Tarixçə: söhbət axtarışı, "Yeni" düyməsi, söhbətlər günlərə görə (Bu gün, Dünən, Əvvəl) kartlarda
- Model və istifadə: rəqəmlər, Avtomatik yoxlama, modellər və istifadəçilər kartlarda; Öyrəndikləri də eyni kart görünüşündə
- Söhbətə qayıdanda yazdığınız mətn və söhbətin yeri itmir
- 1.6.6-1.8.32-dəki hər şey də bu paketdədir

Tech: AiSidebar `.aip-rail` + `.aip-main`; tabs reuse `panel` (null = chat); the chat pane stays mounted (`.aip-chatpane.hidden`); `groupChatsByDay` (updatedAt as ms or string), `chatQuery`; drawers get `.aip-drawer.tab`; UsagePanel `.aip-kvs`. ai.css "design C tabs" block.

## 1.8.32 (2026-12-17)
- Gemini panelinin yeni görünüşü (dizayn B, "Kartlar"): başlıqda və cavabların yanında yuxarı paneldəki Gemini loqosu; başlanğıc ekranında ortada loqo və dörd böyük tez iş kartı (PDF-dən qur, Visio faylı, Birləşdir, Köçür / ad dəyiş; açıq diaqramda Diaqramı göstər və Oxları düzəlt), altında səhifənin öz təklifləri
- Çoxsəhifəli PDF qurularkən irəliləyiş kartı: zolaq və hər səhifə üçün sətir (qurulur, şəkli ilə yoxlanılır, qurulub · N addım, gözləyir)
- Əməliyyat kartı eyni kart görünüşündə; işləyərkən "Dayandır" düyməsi qırmızıdır
- 1.6.6-1.8.31-dəki hər şey də bu paketdədir

Tech: AiButton exports `GeminiMark`; AiSidebar `Welcome` (tiles, `onPrefill`), `PageProgress` (m.pageProg from pageBuild `onPage` events: build / check / done / join); ai.css "design B" block at the end.

## 1.8.31 (2026-12-17)
- Düzəliş (sistem yeniləməsi): "Quraşdır" iki dəfə basılanda (və ya sorğu iki dəfə gələndə) iki quraşdırma eyni anda başlayırdı və hər ikisi interfeysi eyni qovluğa qururdu; Windows-da biri digərinin qovluğunu silməyə çalışıb "EPERM" ilə dayanırdı (1.8.30-un quraşdırılması belə alınmadı). İndi eyni anda yalnız bir quraşdırma / geri qaytarma ola bilər (başqa server prosesi də daxil), düymə basılan kimi bağlanır və hər qurulma öz ayrıca qovluğunda gedir
- Yarımçıq qalmış köhnə qurulma qovluqları bir saatdan sonra özü təmizlənir
- 1.8.30-dakı bütün Gemini düzəlişləri (siyahı nömrələri, PDF ilə "düzəlt" artıq Word deyil) bu paketdədir
- 1.6.6-1.8.30-dakı hər şey də bu paketdədir

Tech: updater.js `claim()` before the first await (in-process `claimed` + `.updates/lock.json` with pid, stale after 30 min or dead pid), `release()` in the finally of install / rollback; builds go to `versions-next/<version>-<stamp>`, stale build dirs (>1 h) removed; `isRunning()` includes the claim. UpdateCenter: `startingRef` guard + disabled button.

## 1.8.30 (2026-12-17)
- Gemini siyahıdakı NÖMRƏLƏRLƏ danışır: "4 qrupa əlavə et", "4-cü qovluğa köçür", "qrup 4.2" = ekranda 4 / 4.2 nömrəli qovluq. Daxili id ilə qarışdırmır (əvvəl "4" başqa qovluğa düşə bilərdi); cavablarda da qovluğu və diaqramı nömrəsi və adı ilə çağırır
- Düzəliş: "düzəlt yenidən 4 qrupa əlavə et" (PDF ilə) Word sənədi kimi başa düşülürdü: server 12, 17 və 4-cü qovluqların diaqramlarını oxuyub sənəd planı qururdu. İndi sənəd (PDF / şəkil / Visio) əsasında qurma və "qovluğa əlavə et" heç vaxt Word sayılmır; Word yalnız "word", "docx", "reqlament", "sənəd hazırla" deyiləndə
- Sənəddən qurarkən Gemini başqa diaqramları oxumur (mənbə sənədin özüdür); başqa işlərdə ən çoxu 2-3 lazımi diaqramı oxuyur
- "Sənədin planı (başlıq, cədvəllər)" addımı yalnız Word sənədi hazırlananda görünür
- 1.6.6-1.8.29-dakı hər şey də bu paketdədir

Tech: routes/ai.js: `docInPlay` (pdf/image/diagramfile or their notes in the last 6 user messages, app snapshots with source 'preview' excluded) and `placeInto` ("əlavə et ... qrupa/qovluğa") switch off the Word trigger unless Word is named; read_diagram is dropped while docInPlay; the MÖVCUD DİAQRAMLAR list shows `[nömrə N] title (processId X)` instead of `#X title`. folderMatch `folderNumberIn` (groups[].no), used by withNamedFolder (create/move/merge), the Visio folder pick and the folder answer. aiSchema WORK_STYLE rules 7-8 (visible numbers, no reading / no Word when building from a document).

## 1.8.29 (2026-12-17)
- Gemini çoxsəhifəli PDF-i (məs. 4 səhifəlik iş axını) artıq bütövlükdə qurur: hər səhifə ayrıca, öz şəkli və mətni ilə qurulur, sonra həmin səhifənin şəkli ilə müqayisə edilib yoxlanılır (çatışmayan nömrələr ona göstərilir) və səhifələr bir diaqramda birləşdirilir; səhifə sonu / əvvəli nişanları birbaşa oxa çevrilir. Əvvəl yalnız birinci səhifə qurulurdu
- Gemini adı çəkilən qovluğa qurur: "Təmir və texnikaya nəzarət şöbəsi qovluğuna əlavə et" yazılıbsa, başqa qovluq təklif etmir, mübahisə etmir; adlar səhv yazılsa da (hərf səhvi, ə/ı/ş/ç/ğ/ö/ü olmadan) tapılır
- Başqa qovluqda eyni adlı diaqram olması artıq qurmağa mane olmur; yalnız eyni qovluqda və ya arxivdə olanda soruşulur
- Visio və diaqram JSON faylını Gemini-yə göndərmək kifayətdir: fayl dəqiq çevrilir (nömrələr və mətnlər fayldakı kimi), qovluq adı yazılıbsa ora qurulur, yazılmayıbsa soruşulur. "Diaqram yüklə" düyməsi ana səhifədən götürüldü
- Visio çevirmə: faylda olmayan (proqramın özünün verdiyi) nömrələr artıq göstərilmir, başlanğıc / son hadisələrinə "End Event" kimi mətn yazılmır, boş köməkçi formalar düşmür
- Yeni Gemini komandaları istənilən səhifədən: diaqramları birləşdir (bir neçə diaqram yeni bir diaqramda, eyni adlı panellər birləşir, birincinin sonu ikincinin başlanğıcına oxla bağlanır, köhnələr qalır), açıq diaqramın adını dəyiş, onu başqa qovluğa köçür. Diaqram və qovluq adla da göstərilə bilər
- Gemini diaqramda addım əlavə edəndə onu əvvəlki addımın yanına, boş yerə qoyur (panelin sonuna yox) və oxunu çəkir; dəyişən addımların oxları yenidən səliqəli çəkilir
- Gemini öz işinə baxır: diaqramda dəyişiklik təsdiqlənəndən sonra diaqramın real şəkli ona göstərilir, problem görsə düzəliş təklif edir. "Oxlar qarışıqdır" kimi yazanda açıq diaqramın şəkli mesajla birlikdə avtomatik göndərilir
- Gemini daha mehriban və anlayışlıdır: tələsik, səhv yazılmış, qarışıq dilli mesajları başa düşür, aydın olanı soruşmadan edir, nə etdiyini qısa və sadə dillə deyir
- Düzəliş: Gemini diaqram açıq ikən yeni diaqram quranda "Naməlum əməliyyat: create_diagram" yazırdı
- 1.6.6-1.8.28-dəki hər şey də bu paketdədir

Tech: new `components/ai/createDiagram.js` (shared create_diagram executor, Home + Diagram), `folderMatch.js` (folderNamedIn / folderByName / itemByTitle; diacritic folding, ending-tolerant words, same-name folders resolve to the first), `pageBuild.js` (buildByPages: per-page build + check with page image and preview, then mergePages), `diagramOps.js` (moveRenameAction, mergeDiagramsAction via mergePages with end/start pills turned into offpage markers). aiAttachments: Visio / diagram JSON -> `diagramfile` attachment converted in the browser (readImportFile join:true). toDiagram/DiagramCanvas/print/export: `node.hideNum` for made-up ids. aiBuild keeps offpage/circle/empty pills textless. Diagram.jsx runAiActions: add_node `id`/`ref`/`after` (findFreeSpot), refs for edges, chooseSides on touched edges (hand bends kept), rename/move/merge cases; aiContext.diagram.groupId. AiSidebar: RESULT_PROMPT look-back after confirmed edits (once, autoCheck), LOOK_WORDS auto snapshot, withNamedFolder. aiSchema: WORK_STYLE block, rule 12 rewritten, rule 13 (all pages), merge_diagrams + name-based move/rename, linter accepts names. Home: "Diaqram yüklə" button, ImportDialog modal and importDiagrams removed; WhatsNew `joinpages` page removed.

## 1.8.28 (2026-12-17)
- Bütün açılan pəncərələr yan panellərin üslubunda: ad / qovluq pəncərələri, arxivdən bərpa, hesabat ixracı, təsdiq pəncərələri, idxal ziddiyyətləri, hesabat sətri, Yeniləmələr / Hesablar / Fəaliyyət mərkəzləri, öz-yoxlama, canlı baxış, Gemini-nin əməliyyat pəncərəsi, addımın popup-u. 52 px başlıq, 30 px kvadrat bağla düyməsi, kiçik böyük hərfli etiketlər, 30 px sahələr və düymələr, bir dolu əsas düymə, nazik ayırıcı xətlər
- Səhifə başlığı (ABŞERON LOGİSTİKA MƏRKƏZİ + bölmənin adı) dörd bölmədə və ana səhifədə: SF Pro Semibold 24 px, sətir hündürlüyü 161%; adı dəyişmək üçün qələm yalnız siçan başlığın üstündə olanda görünür
- Düzəliş: sahələrdə seçilən mətn görünmürdü (seçim rəngi şəffaf idi), indi açıq mavi görünür
- Düzəliş: yeni menyu və panellərdə bəzi düymələrin rəngi itirdi / küncləri kvadrat görünürdü
- 1.6.6-1.8.27-dəki hər şey də bu paketdədir

Tech: `components/sidePanel/dialogs.css` (imported in App.jsx; every rule prefixed `html body`). G2 rules: never `border: ... !important` (the shorthand resets the engine's inline border-image), use border-width/style/color; never force `background !important` on rounded elements (the native square background shows behind the G2 shape), fields excepted. g2Engine `rewriteRule` skips pseudo-element rules (::selection inherited --g2-bgp: transparent from painted inputs).

## 1.8.27 (2026-12-17)
- Diaqramda sağ klik menyuları yan panellərin yeni görünüşündədir: "Bura əlavə et" (Şərh yaz, Tam/Stroke/Kəsik, sadə forma şəkilləri) və addım / panel / ox menyusu ilə onun bütün alt menyuları (Forma/Stil, Ölçü/Panel, Rəng, Mətn, Popup; Panel ad/ölçü; Bağlantı, Görünüş). 30 px sahələr, 5 px künclər, nazik ayırıcı xətlər, açıq olan sətir açıq mavi; "Sil" xətlə ayrılır
- Forma/Stil: forma açılan siyahı yox, bütün formalar şəkil kimi (seçilmiş sərhədlə); Sərhəd yuxarıda
- Rəng (addım və ox): yan paneldəki rəng şəbəkəsi (Standart, 16 rəng, istənilən rəng)
- 1.6.6-1.8.26-dakı hər şey də bu paketdədir

Tech: `components/sidePanel/menus.css` (imported by SelectionMenu and CanvasAddMenu; some `!important` to beat the global input rules), FLYOUT_W 340, `SwatchGroup` exported from AdminPanel, `.sm-tiles` with ShapeTile.

## 1.8.26 (2026-12-17)
- Diaqram yüklə: Visio-dakı bağlantı tərəfi oxu dolama yola məcbur edirsə (hədəfin tərəfi əks tərəfə baxır, iki ox dar keçiddən keçməli olur), ox daha təmiz tərəfə keçirilir; Visio-nun tərəfləri yalnız başqa tərəf aydın şəkildə daha təmiz olanda dəyişir. Böyük diaqramda da bir anlıq iş
- Gemini düyməsinin işarəsi astroid (içəri əyilmiş tərəfli dörd uclu ulduz)
- 1.6.6-1.8.25-dəki hər şey də bu paketdədir

Tech: `chooseSides(process)` in aiRoute.js (per edge 4x4 sides, own small grid of nearby boxes, SIDE_CHANGE 160 per changed side), called in Home `importDiagrams`; `GeminiMark` (sampled astroid path) in AiButton.

## 1.8.25 (2026-12-17)
- Doqquz yeni forma: Dairə (istinad), Başqa səhifəyə, Verilənlər bazası, Çoxlu sənəd, Ekran, Dövr həddi, Qeyd mötərizəsi, Çıxarış, Daxili yaddaş. Hamısı Tam, Stroke və Kəsik olur (Qeyd mötərizəsi həmişə xətdir); diaqramda, çapda, PDF-də və şəkil ixracında eyni görünür, sağ klik menyusunda da var
- Redaktə rejimindəki altı yan panel yeni görünüşdədir (Başlıq, Rəng seçimi, Sütunlar, Proseslər, Oxlar, Paylaş): bölmələr nazik xətlə ayrılır, düymələr və sahələr 30 px, formalar sadə şəkillərlə, seçilmiş sərhədə görə. Bütün imkanlar yerindədir; rəng seçimində 16 rəngdən başqa istənilən rəng üçün xüsusi xana var
- Oxlar: öz döngə nöqtəsi olmayan hər ox artıq ağıllı marşrutla çəkilir (əvvəl yalnız "səliqəyə sal" basılanda). Oxlar qutuların arasındakı boş yollardan keçir, bir-birinin üstünə düşmür, kəsişmir və ucları bir-birinə toxunmur; eyni boşluqda iki ox yan-yana gedir. Böyük diaqram da yarım saniyədən tez yenidən çəkilir, qutu yerindən tərpənmirsə heç yenidən hesablanmır. Visio-dan gələn diaqramlarda da
- Dörd bölmənin yuxarı zolağı yeni: solda Geri və saat | tarix, ortada bölmələr (İş Axışları, Normativ Sənədlər, Şablonlar, Vəzifə Təlimatları) arasında birbaşa keçid, sağda həmişə açıq axtarış, Gemini və aç/bağla. Loqo yuxarı keçəndə ortada o görünür. Gemini artıq bütün dörd bölmədə var
- ALM-AI-nin adı Gemini oldu (düymədə, paneldə, yükləmə pəncərəsində); düymədə tək ulduz, aç/bağla düyməsində siyahı + oxlar işarəsi
- Diaqram yüklə: bir neçə səhifəyə bölünmüş Visio prosesi (səhifə sonunda boş "Başqa səhifəyə" nişanı) bir diaqramda birləşdirilir: eyni adlı zolaqlar bir panel, nişanlar birbaşa ox olur, nömrələr Visio-dakı kimi qalır; istəsəniz söndürülür. Visio-nun boş "Title" başlığı artıq diaqramın adı olmur. "Başqa səhifəyə" forması üçbucaq yox, yeni beşbucaq forma ilə gəlir; verilənlər bazası, ekran, çoxlu sənəd və s. də öz formaları ilə. "A.1", "B.1.2" kimi nömrələr də tanınır
- Gemini-nin yükləmə düzəlişlərindən sonra addımlar üst-üstə düşmür (forma böyüyəndə qonşular yer açır); səhifə nişanlarının formasını dəyişmir
- Yükləmədə zolaqlardakı boş zolaqlar yığılır (addımlar zolağın yuxarısından başlayır), üst-üstə düşən addımlar arasında ox üçün yer qalır, paraleloqram və trapesiyada mətn kənara çıxmır
- Ox etiketləri oxun ən uzun düz hissəsinin ortasında durur (qutunun altında qalmır)
- Yeniliklər turu: yeni formalar və yan panellər, bölmələr arasında keçid, Visio səhifələrinin birləşdirilməsi (adminlər)
- 1.6.6-1.8.24-dəki hər şey də bu paketdədir

Tech: `components/shapes/newShapes.js` (layers fill/back/rim/line/bracket in 0..100, `newShapeMarkup` for print/export, `SHAPE_TILES` 64x40, `NEW_SHAPE_POLY` for arrow contact) + `shapes/ShapeTile.jsx` (also drop ghost + CanvasAddMenu). `sidePanel/sidePanel.css` (`.sp-*`, specificity via `.admin-panel .editor-sidebar.sp`). Routing: `routing/obstacleMap.js` (port of X6 manhattan ObstacleMap, MIT); aiRoute.js search uses per-grid precomputed free/open arrays + typed state arrays, parallel tracks in wide gaps, windowed search then full, fast fail when an end is unreachable, maxGraph auto-jetty end run (Apache-2.0 idea), end zones + JOIN cost in `rerouteStale`, rip-up passes + pairwise re-route (clash/bend score). `stalePaths` now routes every edge without its own via. `hubBar/HubBar.jsx` (+ `DockLogo onDock`, `.hb-comments` slot found by CommentsLayer), `onSwitchHub` from App. Import: `import/mergePages.js` (continuedRuns, lane insert in page order, written ids win via `autoIds`), `import/overlaps.js` after applyAiPatch, PLACEHOLDER_TITLE, NUM regex with letter branches, classify maps to the new types.

## 1.8.24 (2026-12-15)
- Diaqramın baxış rejimində də yuxarı düymələr (Tam en, ALM-AI, Təqdimat, Redaktə et, status) qovluq düymələri kimidir
- Miqyas (həm redaktədə, həm baxışda) bir qutudur: −, sürüşdürmə, + və faiz eyni 30 px, 5 px künclü qutunun içində
- Dörd hesabat səhifəsi eyni üslubda: yuxarı düymələr (Excel-ə çıxart, Excel-dən idxal et, Arxiv, Hamısını təmizlə, Yeni sətir, ALM-AI), status süzgəcləri (seçilən çərçivə ilə vurğulanır), axtarış, "..." və menyu düymələri, cədvəldəki status və sətir düymələri
- Yuxarı paneldəki "N açıq şərh" və göz düyməsi bir qutudur, aralarında nazik xətt (iki ayrı düymə deyil)
- 1.6.6-1.8.23-dəki hər şey də bu paketdədir

Tech: Diagram topbar always `tb-edit` (separators by mode), `.zoom-slider` and `.pill-zoom` restyled as one box (Minus/Plus icons), SheetsPage topbar `tb-list`, hesabat.css overrides at the end.

## 1.8.23 (2026-12-15)
- Diaqramın redaktə rejimində yuxarı düymələr qovluq sətrindəki düymələr kimidir (30 px, 5 px künc, nazik çərçivə): yadda saxla + geri al + irəli al bir qrupda, ALM-AI və bildiriş zəngi yan-yana, sonra Təqdimat və Baxış, sonda status; qruplar arasında nazik ayırıcı. İkinci sətirdəki bölmələr (Başlıq, Rəng seçimi, Sütunlar, Proseslər, Oxlar, Paylaş) eyni düymələrdir: açıq olan vurğulanır, ox işarəsi yoxdur, saylar sadə rəqəmdir; miqyas da eyni üslubda. Baxış rejimi dəyişməyib
- Dörd bölmənin səhifəsində yuxarıdakı axtarış, ALM-AI və aç/bağla düymələri, sətirlərdəki status, qələm, arxiv (və sənədlərdə bax, yüklə) düymələri eyni üslubdadır
- "N açıq şərh · Gizlət" artıq aşağıda üzən zolaq deyil: yuxarı panelin sağında, eyni düymələrlə (təqdimat kimi paneli olmayan ekranda əvvəlki kimi aşağıda qalır)
- "Diaqram yüklə" pəncərəsi yenidən quruldu: böyük önbaxış (Çevrilmiş / Orijinal / Yan-yana), sağda ad, İş axışının nömrəsi, axtarışlı qovluq seçimi, səhifələr, seçimlər və ALM-AI kartı; seçilmiş qovluğa və nömrəyə görə yaradılır
- 1.6.6-1.8.22-dəki hər şey də bu paketdədir

Tech: `.topbar.tb-edit` (Diagram.jsx, edit mode only), `.topbar.tb-list` (Home, PdfList), `.tb-sep`; AdminPanel PillTab without chevron, `Paylaş` after a divider. CommentsLayer finds `.topbar:not(.is-hidden) .top-right` (MutationObserver) and portals `.cm-nav` into a `span.cm-nav-host` it inserts first; otherwise `.cm-bar`. Import window classes renamed `imp-` → `vi-` (the old `.imp-*` rules in styles.css belong to another screen), `import/FolderPicker.jsx`.

## 1.8.22 (2026-12-15)
- İş axışlarında yeni düymə "Diaqram yüklə" ("Yeni qrup yarat"ın yanında): Visio faylını seçin və ya pəncərəyə atın, hər səhifə diaqrama çevrilir. Bütün Visio formatları: .vsdx, .vsdm, .vsd (Visio 5, 2000, 2003-2016), .vdw, .vdx və şablonlar (.vstx, .vst). JSON (bir diaqram və ya qovluq ixracı) və Excel də olur
- Çevirmə: zolaqlar panel olur (adları ilə; şaquli zolaqlar üfüqi panelə çevrilir), formalar ən yaxın formaya (başlanğıc/son, şərt, alt proses, sənəd, verilənlər bazası...), oxlar istiqaməti, tərəfi, etiketi (Bəli/Xeyr) və kəsik xətti ilə. Mətndə yazılmış nömrələr ("1. ...") saxlanılır, yoxdursa addımlar axın sırası ilə nömrələnir. Başlıq CFF çərçivəsindən götürülür. Formanın məlumatları (Shape Data) və Visio şərhləri addımın məlumatına yazılır; sərbəst mətnlər boş formanın adı, oxun etiketi və ya addımın qeydi olur. Fon, şəkil, izah paneli atlanır və pəncərədə deyilir
- Pəncərədə solda çevrilmiş diaqram, sağda Visio-dakı görünüş; səhifələri seçmək, adı dəyişmək, "Visio rənglərini saxla", sonda qovluğu seçib "Yarat və aç"
- ALM-AI yoxlaması (admin): orijinal səhifənin şəklinə və qaralamaya baxıb formaları, mətnləri, panelləri, oxları düzəldir; hər düzəliş göstərilir, "Geri al" ilə qaytarılır. Arxa planda işləyir, gözləmədən yaratmaq olur
- Dörd bölmənin siyahısında solda aşağıda (i): üstünə gələndə bölmələrin statistikası (qrup, alt qrup, say, hər status, arxiv) SF Mono ilə görünür, çəkiləndə gizlənir. Hesabat səhifələrində yoxdur
- Server saatı: panel serverin saatını ofis kompüterlərinin saatı ilə müqayisə edir; server səhvdirsə (məsələn 12 saat geri) panel düzgün vaxtı özü işlədir. Fəaliyyət pəncərəsində developer xəbərdarlığı görür və köhnə səhv vaxtlı qeydləri bir düymə ilə düzəldir (əvvəl yoxlayır, köhnələr ehtiyat nüsxədə qalır)
- Yeniliklər turunda "Diaqram yüklə" səhifəsi (adminlər)
- 1.6.6-1.8.21-dəki hər şey də bu paketdədir

Tech: `frontend/src/import/` (visio/vsdx.js OPC, vdx.js XML, vsd.js binary port of libvisio, MPL 2.0; resolve.js masters/groups/geometry; classify.js; toDiagram.js; preview.js original page SVG; importFile.js sniff; aiAssist.js; ImportDialog.jsx). `POST /api/ai/import-check` (services/aiImport.js, cleanPatch). `components/hubStats/HubStats.jsx`, font "MP SF Mono" (SF-Mono-Medium.otf; "ə" missing in the font → 1ch box). `services/clock.js` patches global Date with an offset measured from X-Client-Time (≥2 computers agreeing, >3 min; CLOCK_FIX=0, CLOCK_OFFSET_MS), `services/activityRepair.js` + `POST /api/activity/repair`. NameModal `orderedGroupOptions` exported.

## 1.8.21 (2026-12-15)
- Siyahını sürüşdürəndə yuxarı paneldə görünən loqo indi diaqram səhifəsindəki loqo ilə eyni ölçüdə və eyni hündürlükdədir (45 px, paneldə yuxarıdan 7 px), dörd bölmədə
- 1.6.6-1.8.20-dəki hər şey də bu paketdədir

Tech: `.topbar .top-logo` height 45px, top 7px (was 30px, vertically centred), matching the diagram top bar's `.logo-full` (150x45 at y 7 in the 60px bar).

## 1.8.20 (2026-12-15)
- Qovluq sətri: yükləmə düyməsi digər üç düymə ilə bir qrupdadır, dördü arasında 4 px; diaqram sətrində status düyməsi, qələm və arxiv arasında da 4 px (dörd bölmədə)
- Siyahını sürüşdürəndə böyük loqo yuxarı panelin altına girəndə panelin ortasında kiçik loqo görünür, yuxarı qayıdanda gizlənir (dörd bölmədə)
- Developer: köhnə (və ya test) versiyaya baxmaq. Zəngdə "Köhnə versiyaya bax" siyahısı: versiyanı seçin, yalnız sizin ekranınız ona keçir; aşağıda solda "Baxış rejimi · Qayıt" düyməsi geri qaytarır. Köhnə versiyada "Qayıt" olmasa: ünvanın sonuna ?ui=reset yazın (məsələn .../maps-panel/?ui=reset)
- Serverdə ən son 30 interfeys versiyası saxlanılır (əvvəl 8). Əvvəl silinmiş versiyalar geri gəlmir
- 1.6.6-1.8.19-dakı hər şey də bu paketdədir

Tech: `uiVersions.js` `KEEP = 30`, `switchUser(..., { preview })` stores `previewFrom`, `forUser` returns `previewFrom` and `all`
(developer only); `POST /api/ui` `{ preview: true }`; `app.js` index `?ui=reset` serves the newest interface and clears
`mp_ui`, whose `syncMyInterface()` then moves the record to itself. `UpdateCenter.jsx` `.upd-old` list in the bell,
`PreviewBar` (App). `Logo.jsx` `DockLogo` (IntersectionObserver on `.home-wrap .logo-full`) in the Home / PdfList top bar.
Download `.gm-wrap` moved into `.group-actions` (gap 4px); `.row-status + .row-actions { margin-left: -10px }`.

## 1.8.19 (2026-12-15)
- Hesabat cədvəlində status düyməsi İş axışları siyahısındakı düymə kimidir (boz, düzbucaqlı, tünd yazı; rəngli pill yox) və sütunu tam doldurur, sağda boş yer qalmır (dörd hesabatda)
- 1.6.6-1.8.18-dəki hər şey də bu paketdədir

Tech: `hesabat.css`: the table's own `.edit-chip` pill / colour overrides removed (the list's `.status-control > .pill-chip.edit-chip` applies), `td.c-status .status-control` 100% wide.

## 1.8.18 (2026-12-15)
- Hesabat səhifələri (dördü də): yuxarı paneldə saat və tarix yerinə hesabatın adı (məsələn "İş axışların hesabatı"); böyük başlıq və alt yazı çıxarıldı
- Status zolağı və saylar cədvəl kimi tam enində, cədvəlin üstündə
- Bir ekran, bir sürüşmə: səhifənin özü sürüşmür, cədvəl pəncərənin qalan hündürlüyünü tutur və yalnız cədvəl sürüşür (yuxarı-aşağı və yana)
- 1.6.6-1.8.17-dəki hər şey də bu paketdədir

Tech: `SheetsPage.jsx` `.hs-top-title` in the top bar, header removed, `.hs-overview-full`; `hesabat.css` page = 100vh
flex column, `.hs-card` flex 1, `.hs-scroll` flex 1 (no max-height); unused `fmtTime` removed.

## 1.8.17 (2026-12-15)
- SF şriftləri indi orijinal fayllardır, heç nə kəsilmədən və çevrilmədən (bütün qalınlıqlar və italiklər, hinting də yerində): kiçik yazı əvvəlki kimi incə və aydın görünür
- 1.6.6-1.8.16-dakı hər şey də bu paketdədir

Tech: `frontend/src/fonts/` holds the original .otf / .ttf files (SF Pro Text 18, SF Pro Display 9, SF Compact Rounded
Medium); `fontFaces.js` lists them (format opentype / truetype). The WOFF2 subsets of 1.8.16 are gone.

## 1.8.16 (2026-12-15)
- SF şriftləri indi panelin özü ilə gəlir (developerin verdiyi fayllar): SF Pro Text (başlıqlar və adi yazı), SF Pro Display (böyük başlıqlar), SF Compact Rounded (rəqəmlər: qovluq və diaqram nömrələri, say, fiqurun nömrəsi). Heç bir kompüterə şrift qurmaq lazım deyil. Çap et səhifəsi də eyni şriftləri yükləyir
- Şriftlər yalnız panelin işlətdiyi hərflərlə kəsildi (Azərbaycan hərfləri, kiril, rəqəmlər, ₼): cəmi 1.1 MB, brauzer yalnız səhifədə lazım olan qalınlıqları yükləyir
- 1.6.6-1.8.15-dəki hər şey də bu paketdədir

Tech: `frontend/src/fonts/` (12 WOFF2 files + `fontFaces.js`: `installFonts()` in `main.jsx`, `fontFaceCss()` in the print
page). Families "MP SF Text" / "MP SF Display" / "MP SF Rounded" first in `--font-text` / `--font-display` / `--font-num`;
print `FONT` lists match. Shape text still uses an installed SF Compact first, else SF Pro Text.

## 1.8.15 (2026-12-15)
- Şriftlər rola görə: rəqəmlər (qovluq nömrəsi 1, 2, 3, diaqram nömrəsi 1.1, say, fiqurun nömrəsi) SF Pro Rounded; başlıqlar və adi yazı SF Pro Text; diaqram fiqurlarının içindəki yazı SF Compact. Cihazda bu şriftlər yoxdursa Inter. Çap et də eyni şriftləri işlədir, fiqurların ölçüsü də SF Compact ilə hesablanır
- 1.6.6-1.8.14-dəki hər şey də bu paketdədir

Tech: `--font-text`, `--font-num`, `--font-shape` in `styles.css`; `.node` / `.node-text-edit` use `--font-shape`, numbers use
`--font-num`; `nodeMeasure.js` measures with `--font-shape`; `printDiagramSvg.js` `FONT` / `FONT_NUM` / `FONT_SHAPE`.

## 1.8.14 (2026-12-15)
- Yazı şrifti SF: SF Pro Rounded (dəyirmi), olmasa SF Pro. Apple cihazlarında (Mac, iPhone, iPad) özü işləyir; Windows-da SF Pro şriftləri kompüterə qurulubsa onlar, qurulmayıbsa əvvəlki kimi Inter. Çap et də eyni şrifti işlədir
- 1.6.6-1.8.13-dəki hər şey də bu paketdədir

Tech: `styles.css` `--font-ui` (ui-rounded, SF Pro Rounded/Display/Text, -apple-system, Inter, ...) on `body`; `printDiagramSvg.js` `FONT` is the same list; self-check card uses `--font-ui`. No font files are bundled.

## 1.8.13 (2026-12-15)
- Qovluğun diaqram sayı (dörd bölmədə): sətirdə, düymələrdən əvvəl sadə rəqəm; dairə, fon və künc nişanı yoxdur (14 px, qalın, bir az solğun)
- 1.6.6-1.8.12-dəki hər şey də bu paketdədir

Tech: `.group-head .group-count` = plain inline number (`background: none`, `opacity: .9`, 14 px, min-width 20 px, 30 px high); the corner badge and its cap-height centring are removed.

## 1.8.12 (2026-12-15)
- Qovluğun say nişanı: kölgə yoxdur, yalnız qovluq kartındakı nazik kənar; rəqəm dairənin tam ortasında (əvvəl bir az yuxarıda görünürdü)
- 1.6.6-1.8.11-dəki hər şey də bu paketdədir

Tech: `.group-count` `box-shadow: none`; digits centred with `text-box: trim-both cap alphabetic` + `padding: calc((22px - 1cap) / 2)` (browsers without it: 1px top nudge).

## 1.8.11 (2026-12-15)
- Qovluğun say nişanı kiçildi: 24 px dairə, rəqəm 12.5 px, kartın küncünə daha yaxın (dizayndakı kimi)
- 1.6.6-1.8.10-dakı hər şey də bu paketdədir

## 1.8.10 (2026-12-15)
- Qovluq sətri (dörd bölmədə): diaqram sayı indi kartın sağ yuxarı küncündə kiçik dairəvi nişandır (ağ fon, nazik kənar); sətirdə yalnız düymələr qalır
- 1.6.6-1.8.9-dakı hər şey də bu paketdədir

Tech: `styles.css` `.group-head .group-count` absolute badge (`top/right: -12px`, 34 px circle), `.group-head` relative.

## 1.8.9 (2026-12-14)
- Şərh İstifadəçiyə: adminlər şərhdə @ ilə İstifadəçi (viewer) hesabını da seçə bilir (siyahıda "İstifadəçi" yazılır). İstifadəçi yalnız adı yazılan şərhi görür və ona cavab yaza bilir; ümumi şərhləri heç vaxt görmür, özü şərh başlaya bilmir (sağ düymədə "Şərh yaz" yoxdur)
- İstifadəçi hesabında diaqram sətrinin statusu adminlərdəki düymə kimi görünür (oxsuz, basılmır)
- @ siyahısından ad seçib dərhal yazanda hərflər yerində qalır
- 1.6.6-1.8.8-dəki hər şey də bu paketdədir

Tech: `routes/comments.js`: `people()` includes viewers (with `role`), `sees()` lets a viewer see only threads whose `to`
names them, `POST /` refuses viewers. `App.jsx` mounts `CommentsLayer` for viewers too (no context menu, no @ list, no
solve). `Status.jsx` read-only `StatusControl` = the admin chip without the arrow (`.status-control.is-readonly`).
`MentionBox` sets the caret in a layout effect.

## 1.8.8 (2026-12-14)
- İş axışları siyahısında qovluğun yükləmə düyməsi (PDF / JSON / hesabat) İstifadəçi (viewer) hesablarında görünmür, yalnız adminlərdə
- 1.6.6-1.8.7-dəki hər şey də bu paketdədir

Tech: `Home.jsx` folder row `.gm-wrap` (download menu) behind `!isViewer`.

## 1.8.7 (2026-12-14)
- Düzəliş: "Sistem yeniləməsi" pəncərəsində köhnə test versiyası (məsələn 1.8.3) ilişib qalırdı, halbuki daha yeni versiya (1.8.6) artıq yayımlanmışdı. İndi yayımlanmış versiyadan köhnə test versiyası özü bağlanır və kart yalnız ondan yeni test versiyasını göstərir
- 1.6.6-1.8.6-dakı hər şey də bu paketdədir

Tech: `uiVersions.clearStaleDrafts()` (a draft older than the newest published interface is marked published) runs after
`POST /update/publish` and once at start (`routes/system.js`); `UpdateCenter.jsx` `testUi` = first draft newer than the
newest published one (`verNewer`).

## 1.8.6 (2026-12-14)
- G2 künclər indi Figma-nın öz riyaziyyatı ilə çəkilir (corner smoothing 60%), brauzerin corner-shape-i ilə yox, bütün brauzerlərdə eyni: Chrome, Edge, Safari, Firefox. Bütün yuvarlaq fiqurlar: düymələr, kartlar, sətirlər, sahələr, menyular, diaqramın fiqurları və zolaq başlıqları. Çap et, Word və PDF şəkillərindəki fiqurlar da eyni G2 əyrisi ilə
- Qovluq sətrində nömrə kvadratı və düymələr eyni küncdə: 5 px, eyni G2 əyrisi. Say (məsələn 5) hər qovluqda eyni enində: 45 px
- Sürükləyib sıralayanda hədəf sətrin ətrafında çərçivə yox, sətrin düşəcəyi yerdə xətt görünür (yuxarı və ya aşağı). Çərçivə yalnız içinə qoyanda (diaqramı qovluğa) qalır
- 1.6.6-1.8.5-dəki hər şey də bu paketdədir

Tech: `g2/g2Math.js` (`g2Path`, Figma smoothing algorithm, per-corner budgets) and `g2/g2Engine.js` (rule rewrite to
`--g2-bg` / `var(--g2-bgp, …)`, SVG `border-image` paint per rounded element, ResizeObserver + MutationObserver + pointer /
focus / transitionend triggers). `corner-shape`, `g2Corners.js` and the vendored polyfill are gone. Print / export boxes,
lane rails and arrow labels use `g2Path`. Reorder drop: `.drag-over.drop-before / drop-after` line (`groupDropSide`,
`itemDropSide` in `Home.jsx`, `pdfs/PdfList.jsx`).

## 1.8.5 (2026-12-14)
- Şərhdə @ad: @ yazanda adamların siyahısı açılır (giriş adı ilə, məsələn @kenan), @k yazanda k ilə başlayanlar qalır; ↑ ↓ və Enter ilə seçilir. Adı yazılan şərhi yalnız yazan və adı çəkilənlər görür (qutunun altında "Yalnız siz və @kenan görəcək"); belə şərhin işarəsində kilid var. Cavabda başqa birinin adını yazsanız, o da söhbətə qoşulur. İstifadəçi (viewer) hesabları siyahıda yoxdur, şərhləri ümumiyyətlə görmür
- Şərhin işarəsini sürükləyib yerini dəyişmək olur (yazan və adminlər; göndərilməmiş yeni şərh də). Qısa basmaq əvvəlki kimi söhbəti açır
- Qovluq sətrindəki say dairəsi (məsələn 5) sətir açıq olanda və üstünə gələndə də görünür
- Yeniliklər: @ad və şərhin yerini dəyişmək səhifəsi
- 1.6.6-1.8.4-dəki hər şey də bu paketdədir

Tech: `routes/comments.js`: `GET /people` (non-viewer, enabled accounts; developer only for himself), `to` = @logins
of the root text (+ ones named in replies of a private thread), `sees()` guards list / reply / patch / delete.
`comments/MentionBox.jsx` (the @ list), `CommentsLayer.jsx` `startMove()` (pin drag → `PATCH anchor`, same page only).

## 1.8.4 (2026-12-14)
- Bütün yuvarlaq künclər G2 (Figma "corner smoothing 60%") əyrisi oldu: düymələr, kartlar, sahələr, menyular, nişanlar. Kənar, kölgə, üstünə gələndə rəng dəyişməsi və açılan menyular əvvəlki kimi işləyir. Diaqramın öz fiqurları dəyişmir (çap və Word/PDF şəkilləri redaktorla eyni qalır). Pill və dairələr dəyirmi qalır
- Bütün brauzerlərdə: Chrome, Edge, Opera, Yandex özü çəkir; Safari və Firefox-da eyni əyrini skript çəkir. Bu iki brauzerdə qovluq və diaqram sətirlərinin özü (menyu açılan sətirlər) dəyirmi qalır ki, menyular alt sətrin altında qalmasın
- Diaqram sətrindəki nömrə (1.1) qovluq nömrəsi kimi: 30 px hündürlük, 5 px künc
- Sürükləmə: əldə gedən sətir indi tam eyni görünür (eyni sətir bölgüsü, alt yazı kəsilmir)
- 1.6.6-1.8.3-dəki hər şey də bu paketdədir

Tech: new `frontend/src/g2/g2Corners.js` (started in `main.jsx`): rewrites every rounded style rule once (+ styles loaded
later): radius × 1.6 and `corner-shape: superellipse(1.82)`, fitted to Figma's 60% corner (`g2/fit-g2.py`, max 1.1% of R).
Skips pills / % / diagram selectors. Without native `corner-shape` the same rules get `--corner-shape` and the vendored
MIT polyfill `g2/vendor/hyperellipse.js` draws them, except popup-hosting rows (`POPUP_HOSTS`) and rules whose ::before /
::after the app uses. localStorage `g2-fallback=1` forces that path in Chrome. `dnd/dragLift.js` puts the copy in the
row's own parent (parent-scoped CSS applies) and corrects for transformed ancestors.

## 1.8.3 (2026-12-14)
- Yeni: kursorla mesaj. Başqasının kursorundakı adın üstünə gəlin, "Mesaj yaz" seçin: mesaj onun ekranında sizin kursorunuzun yanında görünür (kursor bu səhifədə deyilsə, sağ aşağıda) və o bağlayana qədər qalır. "Cavab yaz" ilə cavab vermək olur, sizin mesajınız cavabın üstündə göstərilir
- Yeni: ekranda şərh (Figma kimi). Sağ düymə, "Şərh yaz": diaqramda, İş axışları və Normativ siyahılarında, hesabat cədvəlində, AI söhbətində. Şərh həmin yerə bərkiyir, sürüşdürəndə və yaxınlaşdıranda onunla gedir; qovluq bağlananda, AI paneli bağlananda şərh də gizlənir. Cavablar, "Həll olundu" (✓), silmək (yazan və adminlər), aşağıda "N açıq şərh · Gizlət / Göstər". İstifadəçi (viewer) hesabları şərhləri görmür. Shift + sağ düymə brauzerin öz menyusunu açır
- Siyahıda sürükləmə: sətir/qovluq indi solğun şəkil kimi yox, əldə tutulmuş kimi gedir, yerində qırıq xətli boş yer qalır
- "Redaktə et" pəncərəsində qovluğu dəyişəndə diaqram sürükləmədəki kimi yeni qovluğun sonuna keçir və onun nömrəsini alır
- Qovluq sətirlərinin yeni görünüşü (dörd bölmədə): 30 px nömrə kvadratı (5 px künc), bütün düymələr eyni ölçüdə və bir xətdə, aralarında 10 px; "⋯" yerinə sənəd (yükləmə) işarəsi; diaqram və alt qovluq üçün iki "+" əvəzinə bir (+) düyməsi, basanda "Diaqram / Qovluq" seçimi
- Yeniliklər: dörd yeni səhifə (mesaj, şərh, bir "Əlavə et" düyməsi, başqa qovluğa sürükləmə)
- 1.6.6-1.8.2-dəki hər şey də bu paketdədir

Tech: `routes/presence.js` `POST /msg` (sender/receiver by cid, `canSee` unless it answers a message sent to the sender,
500-char text) + `broadcastAll()`; `PresenceLayer.jsx` hover menu (`openPeer`), composer, `msg` SSE → `inbox` bubbles
(held still under the mouse). New `routes/comments.js` (`data/comments.json`, `/api/comments`, viewers refused, section
access per page) and `frontend/src/comments/` (`anchors.js`: d = diagram units, e = `[data-cm]` / `[data-sel]` /
`tr[data-key]` fractions, r = page column; `CommentsLayer.jsx` portals pins into the host element). "Şərh yaz" also in
`CanvasAddMenu` and the list's selection menu (`MarqueeSelect`, event `mp-comment-new`). AI messages wrapped in
`.aip-cm[data-cm]`. New `frontend/src/dnd/dragLift.js` (empty drag image + solid clone + `.dnd-lifted` gap).
`ArchiveDownIcon.jsx`; folder row CSS at the end of `styles.css`.

## 1.8.2 (2026-12-14)
- Düzəliş: diaqramı başqa qovluğun başlığının üstünə sürükləyəndə səhifə ağ ekrana dönürdü ("Cannot read properties of null (reading 'name')"). İndi başlıqda "Diaqram bu qovluğa köçürüləcək" yazılır və buraxanda diaqram o qovluğa keçir
- Hər səhifə qorunur: bir səhifədə xəta olarsa, ağ ekran əvəzinə "Bu səhifədə xəta baş verdi" və "Səhifəni yenilə" düyməsi görünür (məlumatlar yerində qalır)
- Normativ Sənədlər, Şablonlar və Vəzifə Təlimatları siyahılarında da "Saxlanılıb / Hamısını yadda saxla", "Ləğv et" və "Çıxış" düymələri götürüldü (hər dəyişiklik özü saxlanılır, çıxış ana səhifədədir). Hesabat səhifələrinin yeni görünüşü (düymələr yuxarıda, status başlığın sağında) dörd bölmənin hamısındadır
- 1.6.6-1.8.1-dəki hər şey də bu paketdədir

Tech: `Home.jsx` group-card title guards `draggingG`; `App.jsx` wraps `renderView()` in `ErrorBoundary` (`resetKey` = view +
diagram + report kind, fallback `PageCrashed`); `pdfs/PdfList.jsx` (used by Normativ, Şablonlar, Vəzifə təlimatları) loses
the save / cancel / logout buttons, its autosave stays.

## 1.8.1 (2026-12-14)
- Düzəliş (özünü yoxlamanın tapdığı xəta, "Ox 7 → 8: fiqur 7-in kənarından başlamır"): romb (qərar), paraleloqram və s. kimi əyri kənarlı fiqurun yanındakı fiqurla az fərqli hündürlükdə olanda ox fiqurun küncündən yox, yanındakı boşluqdan başlayırdı. İndi ox həmişə fiqurun öz nöqtəsindən çıxır / ora girir; xətt ancaq bu nöqtə uyğun gələndə düzlənir
- 1.6.6-1.8.0-dakı hər şey də bu paketdədir

Tech: `DiagramCanvas.jsx straightened()`: an end on a `SHAPE_POLY` shape keeps its attach point (its level is the line's
level, or no straightening).

## 1.8.0 (2026-12-14)
- Düzəliş: "Çap et / PDF" yenə işləyir (1.7.10-dan bəri basanda heç nə olmurdu: "printParts is not defined")
- Yeni: özünü yoxlama. Yeni versiyanı developer ilk dəfə açanda proqram özünü yoxlayır (heç nəyi dəyişmir): server səhifələri, hər diaqram, hər fiqur, hər ox (fiqurun kənarından başlayıb-bitirmi, kiçik pillə varmı, fiqurun üstündən keçirmi), panel adları, Çap et (bütöv, səhifələrə böl, portret), Word / PDF şəkli, Excel və JSON faylları. Test datasında 2100-dən çox yoxlama 3-5 saniyə çəkir. Sol aşağıda kiçik kart göstərir, "Ətraflı" ilə xətalar və qeydlər diaqram-diaqram görünür. Nəticə "Sistem yeniləməsi" pəncərəsində test versiyasının yanında da yazılır (Yayımla-dan əvvəl baxmaq üçün)
- Oxlarda kiçik pillələr (2-5 px-lik yan addım, oxu birləşdirəndə və ya fiqurların arasından keçəndə yaranırdı) artıq çəkilmir: xətt düzlənir, ucları fiqurlarda qalır
- İş axışları siyahısında diaqramı başqa qovluğa sürükləmək olur: başqa qovluqdakı diaqramın üstünə buraxanda o yerə, qovluğun başlığına buraxanda qovluğun sonuna keçir və o qovluğun nömrəsini alır (məs. 1.1 → 3.1)
- Hesabat səhifəsi (İş axışların hesabatı): "Excel-ə çıxart", "Excel-dən idxal et", "Arxiv", "Hamısını təmizlə", "Yeni sətir" yuxarı panelə keçdi; "Çıxış" götürüldü; başlığın üstündəki təkrar "İŞ AXIŞLARI" yazısı götürüldü; status zolağı və sayğaclar başlığın sağında, həmişə bir sətirdə
- Kim harada: "diaqramı açıb" və "bu diaqramdadır" ancaq o adam həqiqətən orada olanda görünür (tabı önündədir və siçanı səhifədədir). Siçan səhifədən çıxanda, başqa taba keçəndə görünmür. Telefonda (siçan yoxdur) toxunanda / sürüşdürəndə "telefondan baxır" görünür, ekran sönəndə və ya 1 dəqiqə toxunmayanda itir
- Canlı baxış: baxdığınız adam paneldən çıxanda ortada aydın kart çıxır ("… paneldən çıxdı", saat), arxada son görüntü bulanıq qalır
- AI panelində siçanla sürükləyəndə artıq seçim çərçivəsi çəkilmir
- Yeni versiyaya keçəndə istifadəçilərdə geri sayım 60 saniyədir (əvvəl 10)
- Developer-in "Avtomatik yenilə" düyməsi götürüldü (hamı onsuz da özü yenilənir)
- 1.6.6-1.7.14-dəki hər şey də bu paketdədir

Tech: new `frontend/src/selfcheck/` (checks.js, runner.js, SelfCheck.jsx, selfcheck.css); `GET/POST /api/system/selfcheck`
(data/system/selfcheck.json, newest 15 versions); `buildPrintHtml` (diagramExport.js) and `buildDiagramWorkbook` /
`diagramWorkbookBytes` (excel.js) for checking without printing / downloading. `printDiagramSvg.js` gets `printParts` back.
`DiagramCanvas.jsx`: `withoutJogs()` after `pathPoints0` and after `avoidObstacles0`. `Home.jsx`: `moveToGroup()`,
cross-folder `onItemDragOver/Drop`, folder header accepts a diagram. `SheetsPage.jsx` + `hesabat.css`: actions in the topbar,
`overview` in the header. Presence: the cursor post carries `tab` / `mob`; the server keeps `here` / `mob` per client in
the roster (a phone loses `here` after 60 s without a post; it beats every 25 s while visible). `LiveWatch.jsx`: `.lw-end`
card. `MarqueeSelect.jsx`: `.aip` and the other overlays block the selection box. `uiVersions.forUser`: `auto: always`.

## 1.7.14 (2026-12-14)
- İş axışları siyahısında yuxarıdakı "Saxlanılıb / Hamısını yadda saxla" və "Ləğv et" düymələri götürüldü: hər dəyişiklik onsuz da bir an sonra özü yadda saxlanılır. Saxlanmasa, aşağıda qırmızı xəbərdarlıq əvvəlki kimi çıxır
- 1.6.6-1.7.13-dəki hər şey də bu paketdədir

Tech: `Home.jsx`: `.save-all-btn` / `.cancel-all-btn` removed from the topbar; the autosave effect (1.2 s after a change)
and the `saveError` bar stay.

## 1.7.13 (2026-12-14)
- Kiçildəndə panellərin arasındakı xətlər artıq diaqramın bitdiyi yerdə kəsilmir: ekranın sağ kənarına qədər gedir (kətan heç vaxt ekrandan dar olmur, artıq scroll yaranmır)
- Baxış rejimində kətanın üstündə "əl" kursoru göstərilmir; əl (tutma) kursoru ancaq sürükləyəndə görünür
- 1.6.6-1.7.12-dəki hər şey də bu paketdədir (yeniləmə test rejimi daxil: 1.7.12-dən sonrakı bu paket artıq əvvəlcə ancaq sizdə olacaq, "Yayımla" basın)

Tech: `Diagram.jsx`: `viewW` (scroll area's inner width, ResizeObserver) → `minW = viewW / zoom` to `DiagramCanvas`,
whose `canvasW` is at least `minW`. `.diagram-canvas.can-pan` cursor rule removed.

## 1.7.12 (2026-12-14)
- Yeniləmələr artıq test rejimi ilə gəlir: paketi quraşdıranda yeni ekran əvvəlcə ancaq developer-də olur, adminlər və istifadəçilər əvvəlki versiyada qalır. "Sistem yeniləməsi" pəncərəsində "Test rejimində" kartı: "Yayımla" basanda hamı keçir (10 saniyəlik sayğacla), "Ləğv et" basanda test versiyası silinir və əvvəlki versiyanın faylları (server faylları da) qaytarılır. Diqqət: server tərəfindəki dəyişikliklər (AI, yadda saxlama və s.) quraşdırılan kimi hamıda işləyir, gözləyən ancaq ekrandır. Bu, 1.7.12-dən SONRAKI paketlərdən işləyir (1.7.12-nin özü köhnə quraşdırıcı ilə qoyulur və dərhal hamıya keçir)
- Baxış rejimində diaqramın boş yerindən sol düymə ilə tutub sürükləyəndə görünüş hərəkət edir (Canva kimi), scroll zolağı lazım deyil. Redaktə rejimində boş yerdən sürükləmək əvvəlki kimi seçim çərçivəsi çəkir
- Kimsə diaqramı açıb, amma siçanı səhifədən kənardadırsa (başqa tab, pəncərə, hələ tərpətməyib) diaqramda onun kursoru görünmürdü, ancaq siyahıda "diaqramı açıb" yazılırdı. İndi diaqramın yuxarısında "… bu diaqramdadır" adı görünür (basanda canlı baxış), siçanı tərpədəndə kursoru çıxır
- Ctrl + təkər ilə böyüdəndə: siçan fiqurun üstündədirsə o fiqura doğru, kətanın sol yarısındadırsa sol kənar, sağ yarısındadırsa sağ kənar yerində qalır. Bir hərəkət (təkər / iki barmaq) başladığı qaydanı sona qədər saxlayır. Düymələr və sürgü sol kənardan böyüdür
- 1.6.6-1.7.11-dəki hər şey də bu paketdədir

Tech: `uiVersions.js`: `draft` in `versions/<v>/ui-version.json`, `publicUi()`, `setDraft()`; `forUser()` gives non-developers
only published interfaces, `indexFor()` falls back to the newest published. `updater.js buildFrontend()` writes `draft: true`.
`routes/system.js`: `POST /update/publish {version}`, `POST /update/cancel {version}` (only the newest installed test version;
uses `startRollback`). `UpdateCenter.jsx`: `.upd-test` card. `DiagramCanvas.jsx`: `startPan()` (view mode, empty canvas).
`PresenceLayer.jsx`: `.pr-here` tags for people on this page whose pointer cannot be placed. `Diagram.jsx zoomAround()`:
`zoomModeRef` keeps box / left / right for one wheel gesture (500 ms).

## 1.7.11 (2026-12-14)
- Böyüdüb-kiçildəndə diaqram hər üsulla (− / + düymələri, sürgü, Ctrl + təkər, touchpad-da iki barmaqla) sol kənardan böyüyür: diaqramın başlanğıcı (1-ci fiqur) solda görünür qalır, ortaya doğru qaçmır. Yuxarı-aşağı: təkərdə siçanın hündürlüyü, düymələrdə yuxarı kənar yerində qalır
- 1.6.6-1.7.10-dakı hər şey də bu paketdədir

Tech: `Diagram.jsx` `zoomAround()`: horizontal anchor always the view's left edge (`ox = 0`); vertical the pointer (wheel)
or the top (slider / buttons).

## 1.7.10 (2026-12-14)
- Sol tərəfdəki panel adları böyüdüb-kiçildəndə artıq dəyişmir: yazının ölçüsü və sətirlərə bölünməsi ancaq adın uzunluğundan və panelin hündürlüyündən asılıdır, hər miqyasda eynidir (əvvəl bəzən kiçilib iki sətrə keçirdi və geri qayıtmırdı). Çapda da eyni cür
- Miqyas düyməsi / sürgüsü (− +) ilə böyüdüb-kiçildəndə diaqram artıq ekranın ortasından yox, sol yuxarı küncdən böyüyür: diaqramın başlanğıcı (1-ci fiqur) solda görünür qalır. Ctrl + təkər əvvəlki kimi siçanın olduğu yerdən böyüdür
- 1.6.6-1.7.9-dakı hər şey də bu paketdədir

Tech: new `components/laneLabelLayout.js` (`laneLabelLayout(label, h)`: canvas-measured wrap, 12 → 8 px in 0.5 steps
until the lines fit the 48 px across); `LaneLabel` renders those lines (nowrap) and recomputes once fonts load;
`printDiagramSvg.js` uses the same layout. `Diagram.jsx` `zoomAround()`: no pointer → anchor at the view's top-left (0, 0).

## 1.7.9 (2026-12-14)
- Yan-yana duran iki fiqurun ortası tam eyni hündürlükdə olmayanda ox artıq ucunda kiçik pilləli əyri (xüsusən böyüdəndə qəribə görünən) çəkmir: hər iki fiqurun içinə düşən hündürlükdə düz xətt olur. Yuxarıdan aşağı gedən oxlarda da eynidir. Bu, redaktorda, çapda, Word şəkillərində və PDF fayllarında birlikdə düzəlir
- İş axışları səhifələrində (siyahı və diaqram) yuxarı paneldə "Çıxış" düyməsi artıq yoxdur. Çıxmaq üçün ana səhifədəki "Çıxış" (və ya axtarışdakı "Çıxış" əmri) qalır
- 1.6.6-1.7.8-dəki hər şey də bu paketdədir

Tech: `DiagramCanvas.jsx`: `pathPoints()` wraps the old router (`pathPoints0`) with `straightened()`: opposite sides,
whole route within `SNAP_PX` 24, forward, and a level inside both boxes (6 px in from their edges) → two points at that
level (the arrowhead's own level when it fits). `Diagram.jsx` / `Home.jsx`: logout button removed (palette command kept).

## 1.7.8 (2026-12-12)
- Çap yenə 1.7.4-dəki kimidir: Paylaş panelində "Səhifə" seçimi (Bütöv / Səhifələrə böl) və "Çap et / PDF" düyməsi. Basanda ayrıca səhifə (about:blank) açılmır, brauzerin çap pəncərəsi dərhal açılır
  - Bütöv: bütün diaqram bir vərəqdə, kəsilmədən
  - Səhifələrə böl: böyük diaqram A4 səhifələrə bölünür, panel adları ancaq birinci səhifədə
- 1.7.5-1.7.7-dəki çap səhifəsi (kiçik panel, iki böyük düymə) götürüldü
- 1.6.6-1.7.7-dəki hər şey də bu paketdədir

Tech: `diagramExport.js` and `AdminPanel.jsx` are the 1.7.4 ones again (hidden-iframe `printHtml`, `printSplit` toggle).

## 1.7.7 (2026-12-12)
- Çap səhifəsi: yuxarıdakı ad və düymələrdəki printer işarəsi götürüldü, ancaq iki düymə qaldı ("Tam ölçüdə çap et", "Səhifələrə bölərək çap et"), düymələr daha böyükdür
- 1.6.6-1.7.6-dakı hər şey də bu paketdədir

Tech: `printPageHtml`: no `.t` title, no icon; buttons 22 px text, 26x52 px padding.

## 1.7.6 (2026-12-12)
- Çap səhifəsində artıq diaqramın önbaxışı yoxdur: ortada ancaq iki böyük düymə var, "Tam ölçüdə çap et" və "Səhifələrə bölərək çap et". Birinə basanda çap pəncərəsi dərhal o variantla açılır
  - Tam ölçüdə: bütün diaqram bir vərəqdə, kəsilmədən
  - Səhifələrə bölərək: böyük diaqram A4 səhifələrə bölünür, panel adları ancaq birinci səhifədə
- 1.7.5-dəki kiçik yuxarı panel götürüldü
- 1.6.6-1.7.5-dəki hər şey də bu paketdədir

Tech: `printPageHtml`: on screen `.views` is hidden and `.pick` shows two pill buttons; a click sets `body.m-full|m-split`
and calls `window.print()`.

## 1.7.5 (2026-12-12)
- Çap səhifəsindəki iki böyük düymə ("PDF kimi yadda saxla / Çap et" və "Bağla") əvəzinə yuxarıda kiçik bir panel: "Bütöv | Səhifələrə böl" seçimi, kiçik "Çap et" düyməsi və bağlamaq üçün ×. Seçim dərhal görünür, çap da seçilən kimi olur
  - Bütöv: bütün diaqram bir vərəqdə, kəsilmədən
  - Səhifələrə böl: böyük diaqram A4 səhifələrə bölünür, panel adları ancaq birinci səhifədə
- Paylaş panelindəki 1.7.4-də əlavə olunan "Səhifə" seçimi götürüldü, panel əvvəlki kimidir ("PDF-ə çıxart" çap səhifəsini açır)
- 1.6.6-1.7.4-dəki hər şey də bu paketdədir

Tech: `diagramExport.js`: the hidden-iframe printing of 1.7.4 is gone; `openPrintPage()` opens the page again, `printPageHtml`
holds both views (`.v-full` / `.v-split`, switched by `body.m-full|m-split`) and the `.tb` toolbar (noprint). `AdminPanel.jsx`
is back to 1.7.3.

## 1.7.4 (2026-12-12)
- "Çap et / PDF" düyməsi artıq ayrıca boş səhifə (about:blank, iki böyük düymə) açmır: brauzerin çap pəncərəsi dərhal açılır. PDF üçün orada "PDF kimi yadda saxla" seçin, faylın adı diaqramın adıdır
- Paylaş panelində yeni seçim "Səhifə": "Bütöv" (bütün diaqram bir vərəqdə, kəsilmədən) və ya "Səhifələrə böl" (böyük diaqram A4 səhifələrə bölünür). Əvvəlcədən "Bütöv" seçilidir
- "Səhifələrə böl"də sol tərəfdəki panel adları ancaq birinci səhifədədir, növbəti səhifələrdə təkrarlanmır
- 1.6.6-1.7.3-dəki hər şey də bu paketdədir

Tech: `diagramExport.js`: `printHtml()` writes the print page into a hidden iframe, waits for load and fonts (max 2.5 s),
calls its `print()` and sets the top `document.title` meanwhile (PDF file name); `printPageHtml` / `diagramSections`
shared by `exportDiagramToPdf(process, { orientation, split })` and `exportDiagramsToPdf`. `buildPrintPages({ split })`:
`split: false` = one sheet; rails only on the first column's pages. `AdminPanel.jsx`: `printSplit` toggle.

## 1.7.3 (2026-12-12)
- "Çap et": sol tərəfdəki panellər artıq bir-birindən ayrılmır. Uzun (enli) iş axını ancaq soldan sağa bölünür və hər səhifədə bütün panellər görünür. Belə diaqram həmişə albom (üfüqi) səhifədə çap olunur, portret seçilsə də
- Panellərin arasından növbəti səhifəyə keçmək ancaq diaqram hündürlüyə uzun olanda (enindən hündür və çox hündür) olur, panellər bərabər qruplara bölünür
- Boş səhifə (heç bir fiqur olmayan hissə) artıq çap olunmur
- 1.6.6-1.7.2-dəki hər şey də bu paketdədir

Tech: `buildPrintPages()` returns `{ pages, orientation }`: wide (W >= H) never splits rows and forces landscape when cut;
tall splits rows only below `ROW_SPLIT_ZOOM` 0.4, groups balanced at lane boundaries; pages without a box are skipped.
Single window uses the returned orientation for `@page`; the folder window uses named pages (`.pg.ls` / `.pg.pt`).

## 1.7.2 (2026-12-12)
- "Çap et": uzun diaqram artıq bir səhifəyə sıxılıb kiçilmir. A4-ə oxunaqlı sığmayanda bir neçə səhifəyə bölünür: soldan sağa, fiqurların arasındakı boşluqdan kəsilir (fiqurun ortasından yox). Çox panel olanda panellərin arasından da növbəti səhifəyə keçir. Hər səhifədə sol tərəfdə panel adları və yuxarıda "Səhifə 1 / 2" yazılır
- "Çap et"də mətn bir az böyükdür, oxlar bir az nazik və ucları kiçikdir. Mətn sığmayan fiqur ortadan bərabər böyüyür və oxlar onun kənarına gəlir
- Yenə ancaq "Çap et" üçündür (bir diaqram və qovluğun bir PDF-i). Word şəkilləri, PDF faylları (ZIP) və AI əvvəlki kimi qalır
- 1.6.6-1.7.1-dəki hər şey də bu paketdədir

Tech: `printDiagramSvg.js`: `buildPrintPages()` (A4 picture area 1032x624 / 703x945 px, `MIN_ZOOM` 0.55): columns cut by
`cutNear()` in gaps between boxes, rows by whole lanes; each page is a clipped viewBox with the rails on top. Print text
14 px (`PRINT_TEXT_PX`/`PRINT_NUM_PX`), arrows 1.6 px with a 6.5 marker; grown boxes are centred and the edges are routed
to them. `exportDiagramToPdf` / `exportDiagramsToPdf` render one `.pg` section per page with "Səhifə k / n".

## 1.7.1 (2026-12-12)
- "Çap et" (PDF kimi yadda saxla) pəncərəsində diaqram indi redaktordakı kimi görünür: nömrə küncdə yox, mətnin solunda; mətn redaktordakı kimi sətirlərə bölünür; fiqurların künc formaları eynidir; oxların ucu redaktordakı kimi kiçikdir; sol tərəfdəki panel adları redaktordakı kimi rəngli zolaqda ağ yazıdır
- Kənarlı fiqurlarda (məs. 4.1, 8.1, 14.1) nömrə artıq xəttlərin altında itmir
- Bu dəyişiklik ancaq "Çap et" pəncərəsi üçündür (bir diaqram və qovluğun bir PDF-i). Word şəkilləri, PDF faylları (ZIP) və AI önbaxışı əvvəlki kimi qalır
- 1.6.6-1.7.0-dakı hər şey də bu paketdədir

Tech: new `components/printDiagramSvg.js` (`buildPrintSvg`): each node is laid out off-screen with the editor's `.node/.num/.text`
CSS and its glyph positions are read back (Range rects, baseline probe), lines get `textLength` so a missing Inter keeps the
width; box radii follow the CSS border-radius scaling; lane rails like `.lane-rail` (title laid out with `.lane-label`, the same
shrink steps as `LaneLabel`); editor arrowhead. Used only by `exportDiagramToPdf` / `exportDiagramsToPdf`, which also load Inter.
`buildDiagramSvg` is unchanged (Word, pdfFiles, AI).

## 1.7.0 (2026-12-08)
- Başqasının açdığı menyular da (qovluğun ⋯ menyusu: PDF / JSON / Excel / Word yüklə, status siyahısı və s.) artıq sizin ekranınızda göstərilmir. Pəncərələr kimi: o adam menyuda olanda kursoru gizlənir, bağlayanda yenidən görünür. Başqasının ekranını görmək üçün ancaq canlı baxış var
- 1.6.6-1.6.16-dakı hər şey də bu paketdədir

Tech: `PresenceLayer.jsx`: `openPopup()` returns null (nothing mirrored), `openDialog()` covers `DIALOG` and `MENU` (pointer anchor
`dlg`, hidden by receivers), `popRect()` returns null so older clients' `pop` is ignored.

## 1.6.16 (2026-12-08)
- Adi kursorlar indi canlı baxışdakı oxun eynisidir: eyni forma, ölçü, rəng, ağ kənar və kölgə (1.6.15-də forma hələ köhnə idi)
- 1.6.6-1.6.15-dəki hər şey də bu paketdədir

Tech: `PresenceLayer.jsx` draws `<i className="pr-arrow">` instead of the SVG; `.pr-arrow` / `::before` use the same mask,
size (22x24) and drop-shadows as `.lw-stage .replayer-mouse`.

## 1.6.15 (2026-12-08)
- Başqasının açdığı pəncərənin (Bölmə adını dəyiş, Yeni diaqram və s.) surəti artıq sizin ekranınızda göstərilmir. O adam pəncərədə işləyəndə onun kursoru gizlənir, pəncərəni bağlayanda yenidən görünür
- Kursorlar hər yerdə canlı baxışdakı kimidir: onun rəngində ox və altında yumru ad
- Canlı baxışda kursorun altında ad yazılmır (ancaq bir nəfərə baxırsınız)
- "Ekranınız canlı göstərilir · … baxır" bildirişində "Dayandır" düyməsi: basanda baxış dərhal bitir, baxan "… canlı baxışı dayandırdı" görür
- Ana səhifədə ad dəyişmə pəncərəsi indi hər şeyin üstündədir (əvvəl yandakı kartların qələm düymələri pəncərənin içində görünürdü)
- 1.6.6-1.6.14-dəki hər şey də bu paketdədir

Tech: `PresenceLayer.jsx`: dialogs (`DIALOG`) are no longer sent; `openDialog()` makes the pointer anchor `dlg`, which
receivers hide (`place()`), and `popRect` ignores an older client's `o: 'vp'`; menus next to a row are still sent. Stop button
`.pr-watched-stop` → `POST /api/presence/watch/stop {cid}` (`routes/presence.js`) removes every non-dev watcher and sends
`watch-answer {reason:'stopped'}`. `LiveWatch.jsx` drops `--lw-name`; `.lw-stage .replayer-mouse::after` hidden.
`.pr-name`/`.pr-arrow` restyled as the live pointer. `TitleEditButton.jsx` portals `NameModal` to `document.body`.

## 1.6.14 (2026-12-08)
- Canlı baxış: developer istənilən ekrana dərhal və səssiz baxır: sorğu yoxdur, ekranda bildiriş yoxdur
- Admin (və ya başqası) baxmaq istəyəndə həmin adamın ekranında sorğu çıxır: "… ekranınıza canlı baxmaq istəyir: Rədd et / İcazə ver". İcazə verəndə aşağıdakı bildirişdə kimin baxdığı yazılır ("Ekranınız canlı göstərilir · Aysel Admin baxır"). Rədd edəndə və ya 1 dəqiqə cavab olmayanda baxan bunu görür
- Canlı baxış xeyli sürətlidir: kursor təxminən 0,06-0,1 saniyəyə gəlir (əvvəl 0,25+ saniyə idi və getdikcə gecikə bilirdi)
- Baxılan adamın kursoru yeni görünüşdədir: onun rəngində ox və adı (köhnə qara ox və bənövşəyi dairə yoxdur)
- Fəaliyyət: "Girişlər və çıxışlar" indi paneli açmağı ("panelə girdi") və bağlamağı ("paneldən çıxdı") da göstərir, Daxil ol / Çıxış düyməsini basmayanlar üçün də. Əvvəlki günlər də iş vaxtına görə doldurulur
- 1.6.6-1.6.13-dəki hər şey də bu paketdədir

Tech: `routes/presence.js`: `asking` map, events `watch-ask` / `watch-ask-cancel` / `watch-answer`, `POST /watch/answer`, 60 s timeout;
`me.dev` skips the question and stays unnamed (`names` excludes dev; the notice shows only when `names` is not empty);
`socket.setNoDelay`. `tabOpened`/`tabClosed` write activity `open` / `close` (90 s grace, `MP_LEAVE_MS` for tests).
`PresenceLayer.jsx`: rrweb `sampling.mousemoveCallback: 30` (default 500), flush every 25 ms, approval cards `.pr-asks` and the
notice moved out of the aria-hidden layer (also blocked from the recording). `LiveWatch.jsx`: state `asking`, `catchUp()` moves
the replay timer to the newest event after each batch (queued after rrweb's microtask), Esc on window capture, iframe not
focusable; cursor drawn by `.lw-stage .replayer-mouse` CSS (mask arrow in `--pc`, name from `--lw-name`, counter-scaled).
`ActivityCenter.jsx`: `dayEntries` (open/close or derived from sessions), labels and icons; the lead counts openings.

## 1.6.13 (2026-12-08)
- Diaqramın adının yanında yeni ox düyməsi: basanda həmin qovluğun bütün iş axışları Home-dakı nömrələri və statusu ilə açılır (çoxdursa axtarış da var). Birinə basıb dərhal keçin, geri qayıdıb yenidən seçmək lazım deyil. Açıq olan diaqram işarələnir, ünvan da dəyişir (səhifəni yeniləsəniz həmin diaqramda qalırsınız). Keçməzdən əvvəl yarımçıq saxlama tamamlanır
- "Yeniliklər" pəncərəsində bu yenilik bir dəfə göstərilir
- 1.6.6-1.6.12-dəki hər şey də bu paketdədir

Tech: new `components/DiagramSwitcher.jsx` (Home list via `api.listProcesses`, cached 20 s; Home's folder numbering and
cancelled filter; search when more than 6; Esc / outside click closes). `Diagram.jsx` renders it next to the back chip when
`onOpenProcess` is given and awaits `save()` if dirty; `App.jsx` passes `onOpenProcess` and `key={processId}` so each diagram
mounts fresh. Styles `.dsw*` in styles.css. WhatsNew: page "switcher" (assets/whatsnew/switcher.jpg), TOUR_ID v1.8.

## 1.6.12 (2026-12-08)
- Böyük qovluqda (məs. 14 iş axını) AI-nin cavabı yarımçıq kəsiləndə artıq heç nə itmir: server sənədi qovluğun özündən hazırlayır (başlıq, kod, bütün iş axınları) və bütün hissələri ayrı-ayrı yazdırır. Yarım cümlə və sənədsiz cavab olmur, təkrar yazmaq lazım deyil
- 4-cü maddə tamdır: mətndə işlənən HƏR qısaltma (HD MKİŞ, İRİD, MD, İDŞ, MŞ, MB, AE, XAL ...) 4.2-də izah olunur. Sənəd yazılandan sonra yoxlanılır, əskik olanlar AI ilə əlavə edilir, siyahı əlifba sırası ilədir
- Anlayışlar, giriş, çıxış, sənədləşdirilmiş informasiya və monitorinq cədvəlləri bütün iş axınlarına əsasən ayrıca yazılır (1-3-cü maddələrlə eyni vaxtda)
- Gediş kartında yeni addımlar: "1-4-cü maddələr və cədvəllər", "Qısaltmaların yoxlanması (4.2)"
- Bütün qovluqlar üçün eyni işləyir. 1.6.6-1.6.11-dəki hər şey də bu paketdədir

Tech: `routes/ai.js`: when a Word target exists, an unreadable plan answer is not retried (`parsed = {}` + break), and a plan answer
without `create_word_doc` (or cut off) gets one server-made action per target (title "<FOLDER> FƏALİYYƏTİNİN TƏŞKİLİ PROSESİ", code
from the folder's initials, scope from the diagram titles). `aiWordWriter.writeFrame` runs a 3rd parallel call `TABLES_SYSTEM`
(definitions, abbreviations incl. every abbreviation seen in the diagrams, inputs, outputs, records, monitoring) merged by
`mergeTables` (no doubles, 4.2 sorted); after all sections `abbreviationsIn` + `missingAbbreviations` find abbreviations used in the
text but not in 4.2 and one short call explains them (status `write`/`written` id `abbr`). aiWord limits raised (80 abbreviations).

## 1.6.11 (2026-12-07)
- AI-nin hazırladığı hər Word sənədi serverdə saxlanılır və söhbətdə fayl kartı kimi görünür: istənilən vaxt, istənilən kompüterdən, səhifəni yeniləsəniz də bir kliklə yenidən yükləyə bilərsiniz (ad, ölçü, iş axını sayı görünür)
- AI-nin cavabında diaqram nömrəsi iki dəfə yazılmır ("1.1 Mal qəbulu ... (1.1)" artıq olmur)
- 1.6.6-1.6.10-dakı hər şey də bu paketdədir

Tech: `aiStore.saveOutput` / `loadOutput` (`data/ai/outputs/<hash>.docx` + `data/ai/outputs.json`, Mongo + data/ like every file);
routes `POST /api/ai/outputs` (raw body, `X-File-Name` URI-encoded, `X-Chat-Id`) and `GET /api/ai/outputs/:hash` (UTF-8 filename).
`runWordActions(..., { onFile })` → `AiSidebar.confirmActions` uploads each file (`aiApi.saveOutput`) and stores `files` on the
system message; `MadeFile` card downloads via `aiApi.output`. Reply cleanup drops "(#id)" / "(1.1)" when the line already names
that number.

## 1.6.10 (2026-12-07)
- ALM-AI işləyərkən mətn sətri əvəzinə vizual gediş kartı görünür: addımlar (diaqramlar oxunur, sənədin planı, 1-3-cü maddələr, 5-ci maddə), işarələr, irəliləmə zolağı və hər iş axını öz nömrəsi ilə (2.1, 2.2 ...): gözləyir, yazılır, hazırdır. AI-nin öz fikirləri "Ətraflı" altında qalır
- Diaqramlar hər yerdə Home-dakı nömrə ilə göstərilir (2.1 Xidmət satışı ...), daxili id (#124) artıq göstərilmir: AI-nin cavabında, "Oxudu" sətrində, təsdiq pəncərəsində və AI qovluğunda
- 1-3-cü maddələr daha tez yazılır: iki kiçik sorğu eyni vaxtda gedir. Hər AI sorğusunun vaxt limiti var (2 dəqiqə), bir yavaş model bütün sənədi saxlamır
- AI qovluğu hər qovluq üçün 1-3-cü maddələri də əvvəlcədən yazır: eyni qrupu yenidən istəyəndə sənəd dərhal hazır olur. "Öyrəndikləri"-ndə neçə qovluğun hazır olduğu görünür
- 1.6.6-1.6.9-dakı hər şey də bu paketdədir

Tech: `AiProgress` in `AiSidebar.jsx` (+ `.aip-prog*`, `.aip-chip` in ai.css) built from status events `read` (now with `no`),
`phase: plan-done`, `write` and new `written` (aiWordWriter). Home's `aiContext` sends `processes[].no` (row number); `routes/ai.js`
`numberOf` (context, else `brain.numberOf`) adds `no` to every status, writes "[nömrə 2.1]" into the sources, replaces "#id" in the
reply, sends `meta.numbers`; rule in the reply section of the prompt. `procName` in aiActions shows the number. `writeFrame` = two
parallel calls (PART_A purpose+audience, PART_B responsibility), each with a time limit (`askOne(..., {timeoutMs})` →
`AbortSignal.any`), retry only within 60 s; sections also limited to 120 s per call. Frame cache key = `frameKey` (diagram ids +
hashes, order-free). `aiBrain`: `brainAsk` (3 min limit), `nextFrame` pre-writes articles 1-3 per folder (top-level first) once all
its diagrams are written; status `framesReady/framesTotal`; folders.md and prompt map show "2.1 title [id 124]".

## 1.6.9 (2026-12-07)
- 10 cümlə qaydası indi 1-3-cü maddələrə də aiddir: 1.1, 1.2 (Məqsəd və təyinat), 2.1 (Tətbiq sahəsi) və 3.1, 3.2 ... (Məsuliyyət) hər biri 5 cümlə, yeni abzas, 5 cümlə
- Bu mətni AI qrupun BÜTÜN iş axınlarını oxuyub ayrıca yazır: kim nəyə məsuliyyət daşıyır, hansı struktur vahidlər, hansı sistemlər iştirak edir
- Şablonun sabit cümlələri (2.3, 2.4, İRİD, İdarə Heyəti, qüvvəyə minmə) və siyahılar (2.2.1 ..., anlayışlar) olduğu kimi qalır
- AI-nin qovluğu bu mətni də yadda saxlayır: diaqramlar dəyişməyibsə növbəti dəfə dərhal hazırdır
- 1.6.6-1.6.8-dəki hər şey də bu paketdədir

Tech: `aiWordWriter.writeFrame` (one call per document, runs in parallel with the section writers, FRAME_SYSTEM prompt with every
diagram's summary and steps, one retry when an item is under 9 sentences, `shapeItem` → "5\n5"); `fillWordSections` replaces
`purpose`/`audience`/`responsibility`; cache `getFrame`/`putFrame` → `aiBrain.cachedFrame`/`storeFrame` (`ai-brain/frames/`, key =
title + diagram hashes). `aiWord.js`: `longItem` makes the 2nd part of 1.x / 2.1 / 3.x an unnumbered paragraph (same as 5.N.k);
`strLines` keeps the break. `AiSidebar.jsx`: status for the frame step.

## 1.6.8 (2026-12-07)
- AI qovluğu ADI ilə də tanıyır: "Biznes departamenti prosesini düzəlt" nömrə ilə ("2 prosesini düzəlt") eyni işləyir; söz sonluqları ("departamentinin", "şöbəsinin") və yazı səhvləri ("porsesini", "duzeld") mane olmur
- Bir qrup həmişə TƏK Word sənədidir: AI qrupu öz-özünə bir neçə sənədə bölsə, server onları bir sənəddə birləşdirir (bütün iş axınları, cədvəllərin bütün sətirləri ilə). Ayrı sənədlər yalnız "ayrı-ayrı" yazanda
- "Maksimum 3 diaqram" kimi köhnə məhdudiyyət artıq yoxdur, AI-yə bunu açıq deyilir
- Mətndə türk sözləri (inceleme, yakın ...) işlədilmir, yalnız Azərbaycan ədəbi dili
- 1.6.6 və 1.6.7-dəki hər şey də bu paketdədir

Tech: `resolveWordTargets` matches folder names by 5-letter word stems (all words of the name, most specific name wins, folders
inside a named folder are not repeated). `routes/ai.js`: verb/word regexes accept "düzəld/duzeld/hazirla/vord/porses"; split
`create_word_doc` actions that belong to one resolved target are merged (first keeps its frame, lists are unioned, title
"<FOLDER> FƏALİYYƏTİNİN TƏŞKİLİ PROSESİ", note in the reply) unless the message says "ayrı". WORD_DOC: folder-by-name rule, no
diagram limit. aiWordWriter: no Turkish words rule.

## 1.6.7 (2026-12-07)
- ALM-AI-nin serverdə öz qovluğu var (ai-brain): yer məhdudiyyəti yoxdur, 24/7 işləyir, yeniləmə paketinə və GitHub-a getmir
- Diaqram saxlanan kimi (1-2 saniyə ərzində) AI onu yenidən oxuyub yadda saxlayır; başqa yerdən (Vercel, başqa kompüter) edilən dəyişiklikləri də 45 saniyə ərzində görür. Qutunu sadəcə yerindən tərpətmək yeni oxunuş sayılmır
- Diaqram bir neçə dəqiqə dəyişməyəndə AI onun Word izahını (5.N.1, 5.N.2: 5 + 5 cümlə) və öz qeydlərini əvvəlcədən yazır. Word sənədi istəyəndə hazır olanlar dərhal götürülür, yalnız dəyişmiş diaqramlar yenidən yazılır: sənəd daha tez hazırlanır
- AI qovluq quruluşunu (1, 1.1, 1.1.2 ..., Home-dakı nömrələrlə) həmişə bilir, hansı ekranda olursa olsun
- AI söhbətlərdən faydalı nə öyrənsə öz qeyd dəftərinə yazır (limit yoxdur) və sonrakı söhbətlərdə istifadə edir
- "Öyrəndikləri" pəncərəsində AI qovluğunun vəziyyəti görünür: neçə diaqram oxunub, neçə Word izahı hazırdır, növbə, qeydlər, qovluğun ölçüsü
- 1.6.6-dakı hər şey də bu paketdədir

Tech: new `backend/services/aiBrain.js` (own server only, `startBrain()` in app.js): folder `<project>/ai-brain` (env `AI_BRAIN_DIR`),
`store.onWrite` listener (new in store.js, fired by every putFile) + 45 s poll with new `store.listChangedSince` (Mongo `updatedAt` / disk mtime).
Per diagram `diagrams/diagram-<id>.json|.md`: `flowOf` reading, `diagramHash` (aiLearn.js, positions ignored), ready section (`hash`-bound),
AI notes. `folders.json|md` = Home numbering (same as `groupNumber` in Home.jsx). Background writer: quiet `AI_BRAIN_QUIET_MIN` (3),
gap `AI_BRAIN_GAP_SEC` (20), `AI_BRAIN_DAILY` (400) calls/day, 15 min pause on quota errors, `AI_BRAIN_PREWRITE=0` turns it off;
usage is recorded as user "ALM-AI (fon)". `fillWordSections` takes `cache {get, put}` (cachedSection / storeSection), status `write` has
`ready`. Prompt: `brain.promptText()` (folder map + notes) is added to the knowledge, `notesFor(ids)` to the Word sources; new
response field `memo` → `brain.addNotes`. `/api/ai/learn` returns `brain` status, POST rescans. ai-brain is skipped by
make-update, githubPush and .gitignore.

## 1.6.6 (2026-12-07)
- AI Word proses sənədi üçün diaqramları indi tam oxuyur: hər addımı, hər oxu (iş kimdən kimə keçir), "Bəli"/"Xeyr" budaqlarını, panellər arası ötürmələri, kəsik (paralel) oxları və qutuların içindəki "Ətraflı" və "Risklər" məlumatını
- Qovluq və ya qrup üçün ("1 prosesini düzəlt", "1.1-1.5 prosesini düzəlt") bütün diaqramlar, alt qovluqlar da daxil, TƏK bir sənədə düşür; 3 diaqram limiti yoxdur. Ayrı sənədlər üçün "ayrı-ayrı" yazın
- 5-ci maddədə hər iş axınının öz bölməsi var (5.4, 5.5 ...): hər bölmədə 2 bənd, hər bənd 10 cümlə (5 cümlə, yeni abzas, 5 cümlə). Mətn həmin diaqramın real addımlarından yazılır, qrupun digər iş axınları da nəzərə alınır
- "Prosesin addımları" cədvəli hər iş axınının bəndinə istinad edir (məs. "Bu Prosesin 5.5.1-ci yarımbəndi")
- 1.6.1-1.6.5-dəki sərt yoxlama çıxarıldı: bir cümlə əskik olanda bütün sənəd artıq imtina edilmir. AI cavab verməsə, o iş axınının mətni diaqramın özündən yazılır və bu barədə qeyd göstərilir
- Gözləyərkən hansı iş axınının yazıldığı görünür ("İş axını izahı yazılır (2/5): ...")

Tech: built on the 1.6.0 AI files (the 1.6.1-1.6.5 strict `lintWordDocument` and the 422 "keyfiyyət yoxlaması" error are gone).
`aiLearn.js`: new `flowOf` / `readFlow` (whole diagram in flow order: depth-first from the start boxes, every arrow incl. unlabeled
ones, lane hand-offs, real loops via the DFS path, node info sections/risks, a one-line `summary`); `resolveWordTargets` makes one
document per named folder with all descendant folders (`idsDeep`), merges a range like 1.1-1.5 into one document named after the
parent, splits only when the message says "ayrı"; `sourcesForTargets` has no diagram limit and returns the flows by id.
New `services/aiWordWriter.js`: `fillWordSections` writes one section per diagram with its own model call (concurrency 4, group
map of all diagrams in the prompt, one retry when under 18 sentences, `shapeClauses` → 2 clauses of "5 sentences\n5 sentences",
`fallbackSection` from the diagram when the model fails, a Vercel time guard). `routes/ai.js` pins each create_word_doc to its
resolved folder's diagram ids, then calls the writer (status `write`). `aiSchema.js` WORD_DOC: model leaves sections/steps empty
when there are diagrams, fuller purpose/scope/responsibility. `aiWord.js`: no 3-diagram limit, a clause's second part is an
unnumbered paragraph, steps refer to 5.N.k yarımbənd, a missing picture is reported instead of silently dropped.
`AiSidebar.jsx`: shows the `write` status.

## 1.6.5 (2026-12-03)

- Corrected update package manifest version so the updater detects this release as newer than 1.6.2.
- Workflow explanation validation and automatic diagram reading changes are included in this release.

## 1.6.2 (2026-12-03)
- Word proses sənədində hər bölmənin mətn keyfiyyəti artıq yoxlanılır: dəqiq 2 ayrı abzas və hər abzasda dəqiq 5 tam cümlə tələb olunur.
- Bir cümləlik, natamam və ya siyahı formasında olan bölmələr öz-özünə qəbul edilmir; AI-yə konkret xəta bildirilərək tam məzmunu yenidən yaratmaq tapşırılır.
- İki abzasın məzmunu diaqramdakı real başlanğıc şərtləri, addımlar, icraçılar, yoxlamalar, qərar budaqları və nəticələrdən qurulmalıdır. Mənbədə olmayan faktlar əlavə edilə bilməz.

Tech: `aiSchema.js` now validates every `create_word_doc` action regardless of active UI view and returns section-specific retry errors for paragraph count, sentence count, paragraph length, and clause type. `WORD_DOC` prompt/schema now consistently requires exactly two string paragraphs per section.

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

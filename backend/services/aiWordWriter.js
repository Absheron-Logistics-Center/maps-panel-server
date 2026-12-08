// aiWordWriter.js
// Writes the 5th article of a Word process document: one section per İş axını
// (5.4, 5.5 ...). Each diagram is read in full (aiLearn.flowOf: every step, every
// arrow, Bəli/Xeyr branches, hand-overs between panels) and the model writes its
// section on its own, in a separate small request:
//   2 clauses (5.N.1, 5.N.2); each clause = 10 sentences written as
//   5 sentences, a line break, 5 sentences (20 sentences per İş axını),
//   plus the rows of the "Prosesin addımları" table for that İş axını.
// A short answer is sent back once with the exact problem. Nothing here can stop
// the document: if a diagram cannot be written by the model, a plain text built
// from the diagram itself is used instead, so every İş axını always has its section.

import { readFlow } from './aiLearn.js';

const SENT_SPLIT = /(?<=[.!?…])\s+(?=[A-ZƏÜÖĞIİŞÇ“"«(0-9])/u;
const clean = t => String(t || '').replace(/—/g, '–').replace(/\s+/g, ' ').trim();

export function sentencesOf(text) {
  return clean(text).split(SENT_SPLIT).map(x => x.trim()).filter(x => x.length > 2);
}

const STYLE_EXAMPLE = `Normativ sənəd layihəsi hazırlandıqdan sonra sifarişçi struktur vahid onu əsaslandırma forması ilə birgə məsul struktur vahidə təqdim edir. Məsul struktur vahid layihəni metodoloji təhlil edir və təhlil zamanı sənədin prinsiplərə uyğunluğunu, iştirakçıların səlahiyyətlərinin dəqiq bölüşdürülməsini yoxlayır. Metodoloji təhlil bitdikdən sonra layihə baxılması və münasibət bildirilməsi üçün HD-yə, İRİD-ə və ATONŞ-a göndərilir. Rəyçi struktur vahidlər öz səlahiyyətləri daxilində layihəyə rəy verir və rəylər məsul struktur vahiddə toplanır. Rəylər icmallaşdırıldıqdan sonra sifarişçi struktur vahid müvafiq düzəlişləri edir və yenilənmiş layihəni təqdim edir.`;

const SYSTEM = `Sən "Abşeron Logistika" MMC-nin normativ sənədlərini yazan mütəxəssissən. Proses sənədinin 5-ci maddəsi
üçün BİR iş axınının bölməsini yazırsan.

ƏVVƏLCƏ DİAQRAMI TAM OXU (aşağıda mətn kimi verilib):
- Panellər = icraçılar (struktur vahidlər, sistemlər: UDPAS, WMS, Billing, ANBAR ...).
- Addımlar axın ardıcıllığı ilə verilib; "→" oxdur: iş həmin addımdan növbəti addıma keçir.
- "(A → B ötürülür)" iş bir paneldən digər panelə ötürülür deməkdir; bunu mətndə mütləq göstər.
- "Bəli"/"Xeyr" və digər etiketli oxlar qərar budaqlarıdır: hər budaqda nə baş verdiyini yaz.
- "kəsik ox" paralel/əlavə əlaqədir (məs. hesablama, məlumat ötürülməsi), "geri qayıdır" təkrar dövrədir.
- "Ətraflı" və "Risklər" qutunun içindəki əlavə məlumatdır, faydalıdırsa istifadə et.
- "QRUPUN BÜTÜN İŞ AXINLARI" siyahısı bu sənədə daxil olan bütün diaqramlardır. Onu oxu ki, bu iş axınının
  qrupdakı yerini başa düşəsən (məs. mal qəbulundan sonra saxlanc, sonra çıxış). Mətndə YALNIZ bu iş axınının
  addımlarını izah et, digərlərini təkrarlama; əlaqə diaqramlardan aydın görünürsə bir cümlə ilə qeyd edə bilərsən.

SONRA YAZ:
- "title": bölmənin adı: iş axınının mahiyyəti, qısa, "iş axını" sözləri olmadan, ilk hərf böyük
  (məs. "Mal çıxışı əməliyyatlarının həyata keçirilməsi").
- "clauses": DƏQİQ 2 bənd. HƏR bənd 10 tam cümlədir və 2 hissəyə bölünür: hər hissə DƏQİQ 5 cümlə.
   Format: "clauses": [ ["1-ci hissə: 5 cümlə", "2-ci hissə: 5 cümlə"], ["3-cü hissə: 5 cümlə", "4-cü hissə: 5 cümlə"] ]
   Cəmi 20 cümlə. Proqram hər bəndi nömrələyir (5.N.1, 5.N.2), hissələr arasında yeni sətir qoyur.
   1-ci bənd: axının nə ilə başladığı (başlanğıc hadisə və mənbə), ilk addımlar, hansı panelin nə etdiyi, işin hansı panelə
   necə ötürüldüyü, hansı sistemə nə daxil edildiyi.
   2-ci bənd: sonrakı addımlar, yoxlamalar, qərar budaqları və onların nəticəsi, paralel (kəsik ox) əlaqələr, sənədlər,
   axının necə bitdiyi və nəticənin kimə çatdırıldığı.
- Diaqramdakı BÜTÜN addımları ardıcıllıqla əhatə et, heç birini buraxma (bir cümlədə 2-3 əlaqəli addımı birləşdirmək olar).
- Hər cümlə konkret olsun: kim (panel), nə edir, nəyə əsasən, nəticədə iş haraya keçir. Ümumi, boş, təkrar cümlə yazma.
- Diaqramda olmayan müddət, məbləğ, şəxs adı, sənəd adı UYDURMA.
- YALNIZ Azərbaycan ədəbi dili: türk sözləri işlətmə (inceleme → araşdırma/baxış, yakın → yaxın, sonra olarak → sonra,
  gerçekleştirilir → həyata keçirilir, dahil → daxil, ödeme → ödəniş).
- Üslub: rəsmi normativ, indiki zaman ("... daxil edilir", "... yoxlanılır", "... ötürülür", "... təmin edilir").
  Bənd nömrəsi (5.4.1) və addım nömrəsi (3.1) YAZMA. Uzun tire (—) işlətmə. Azərbaycan dilində, düzgün hərflərlə.
- "steps": "Prosesin addımları" cədvəli üçün bu iş axınının 2-5 əsas addımı:
  { "step":"addımın adı (isim forması)", "executor":"panel adı", "informed":"məlumatlandırılan panel və ya \\"\\"",
    "clause":1 və ya 2 (hansı bənddə izah olunub), "document":"diaqramda adı çəkilən sənəd və ya \\"\\"" }

- "notes": bu diaqramı başa düşmək üçün ÖZ QEYDLƏRİN (3-10 qısa cümlə): məqsədi, əsas ötürmələr, sistemlər,
  sənədlər, qrupdakı əlaqələr, diaqramda gördüyün boşluqlar (etiketsiz qərar budağı, sonu olmayan axın və s.).
  Bu qeydlər sənədə düşmür, sənin yaddaşında saxlanılır.

Şirkətin real sənədindən nümunə üslub (5 cümlə):
"${STYLE_EXAMPLE}"

CAVAB YALNIZ bir JSON obyekti: {"title":"...","clauses":[["5 cümlə","5 cümlə"],["5 cümlə","5 cümlə"]],"steps":[...],"notes":["..."]}`;

function parseJson(text) {
  const t = String(text || '').replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  try { return JSON.parse(t); } catch { /* try the first {...} */ }
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch { /* fall through */ } }
  return null;
}

/**
 * Any answer → exactly 2 clauses, each "5 sentences\n5 sentences" (20 sentences in all).
 * A different count is spread evenly: 2 clauses, each split into two halves.
 */
export const PER_PART = 5;
export const TARGET = PER_PART * 4;
export function shapeClauses(raw) {
  const flat = v => (Array.isArray(v) ? v.flatMap(flat) : [typeof v === 'string' ? v : v?.text || '']);
  const all = flat(raw).map(clean).filter(Boolean).flatMap(sentencesOf);
  if (!all.length) return { clauses: [], count: 0 };
  const split = (arr, n) => { const out = []; let at = 0; for (let k = 0; k < n; k++) { const len = Math.round((arr.length - at) / (n - k)); out.push(arr.slice(at, at + len)); at += len; } return out; };
  const parts = all.length >= 18 && all.length <= 22
    ? [all.slice(0, 5), all.slice(5, 10), all.slice(10, 15), all.slice(15)]
    : split(all, all.length >= 4 ? 4 : all.length);
  const join = ps => ps.map(x => x.join(' ')).filter(Boolean).join('\n');
  const clauses = parts.length >= 4 ? [join(parts.slice(0, 2)), join(parts.slice(2))] : [join(parts)];
  return { clauses: clauses.filter(Boolean), count: all.length };
}

const lowerFirst = t => (t && !/^\p{Lu}{2}/u.test(t) ? t.charAt(0).toLocaleLowerCase('az') + t.slice(1) : t);
const noDot = t => clean(t).replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').replace(/[.;:,]+$/, '');

/** A plain section built from the diagram itself (used only when the model cannot answer). */
export function fallbackSection(flow) {
  const items = (flow?.items || []).filter(i => i.text);
  const title = clean(flow?.title).replace(/\s*üzrə iş axını\s*$/i, '').replace(/\s*iş axını\s*$/i, '') || 'İş axını';
  if (!items.length) return { title, clauses: [`Bu iş axını "${title}" diaqramına uyğun olaraq həyata keçirilir.`], steps: [] };
  const groups = Array.from({ length: Math.min(TARGET, items.length) }, () => []);
  items.forEach((it, i) => groups[Math.floor(i * groups.length / items.length)].push(it));
  const sent = groups.map((g, k) => {
    const what = g.map(it => lowerFirst(noDot(it.text))).join(', sonra ');
    const lane = g[0].lane;
    if (k === 0) return `İş axını ${lane} panelində ${what} ilə başlayır.`;
    if (k === groups.length - 1) return `Sonda ${lane} panelində ${what} həyata keçirilir.`;
    return `Bundan sonra ${lane} panelində ${what} həyata keçirilir.`;
  });
  const steps = items.filter(i => i.kind !== 'pill').slice(0, 4).map((it, i, arr) => ({
    step: noDot(it.text), executor: it.lane, informed: arr[i + 1]?.lane !== it.lane ? (arr[i + 1]?.lane || '') : '', clause: i < arr.length / 2 ? 1 : 2, document: ''
  }));
  return { title, clauses: shapeClauses(sent).clauses, steps, fallback: true };
}

function cleanSteps(list, lanes) {
  return (Array.isArray(list) ? list : []).slice(0, 6).map(r => ({
    step: noDot(r?.step), executor: clean(r?.executor) || lanes[0] || '', informed: clean(r?.informed),
    clause: Number(r?.clause) === 2 ? 2 : 1, document: clean(r?.document)
  })).filter(r => r.step);
}

/** One İş axını → { title, clauses:[5 sentences, 5 sentences], steps }. */
export async function writeFlowSection(flow, { ask, docTitle = '', group = '', onTokens, deadline = Infinity } = {}) {
  const user = `Sənəd: ${docTitle || '(proses sənədi)'}\n${group ? `\n=== QRUPUN BÜTÜN İŞ AXINLARI (bu sənəddə) ===\n${group}\n` : ''}\n=== YAZACAĞIN İŞ AXINI (tam oxunmuş diaqram) ===\n${flow.text}\n\nBu iş axını üçün bölməni JSON kimi yaz: 2 bənd, hər bənd 2 hissə × 5 cümlə (cəmi 20 cümlə).`;
  let msgs = [{ role: 'user', content: user }];
  let best = null;
  for (let round = 0; round < 2; round++) {
    if (round && Date.now() > deadline - 25000) break;   // no time for a second try
    let out;
    try { out = await ask(SYSTEM, msgs); } catch (e) { if (best) break; throw e; }
    onTokens?.(out);
    const j = parseJson(out.text);
    const shaped = j ? shapeClauses(j.clauses) : { clauses: [], count: 0 };
    const cand = j && shaped.clauses.length ? {
      title: noDot(j.title) || fallbackSection(flow).title,
      clauses: shaped.clauses,
      steps: cleanSteps(j.steps, flow.lanes || []),
      notes: (Array.isArray(j.notes) ? j.notes : []).map(clean).filter(Boolean).slice(0, 30),
      model: out.model || null,
      count: shaped.count
    } : null;
    if (cand && (!best || cand.count > best.count)) best = cand;
    if (cand && cand.count >= TARGET - 2) break;
    const problem = !cand ? 'Cavab etibarlı JSON deyildi.'
      : `Mətn qısadır: cəmi ${cand.count} cümlə yazmısan, ${TARGET} lazımdır. Diaqramdakı bütün addımları, ötürmələri və qərar budaqlarını əhatə edərək 2 bənd yaz, hər bənd 2 hissə, hər hissə DƏQİQ 5 tam cümlə (format: [["5","5"],["5","5"]]).`;
    msgs = [...msgs, { role: 'assistant', content: String(out.text || '').slice(0, 12000) }, { role: 'user', content: `[Sistem yoxlaması] ${problem} Cavabı YALNIZ JSON kimi yenidən qaytar.` }];
  }
  if (!best) throw new Error('bölmə yazılmadı');
  return best;
}

/* ------------------------------------------------------------------ */
/* articles 1-3: purpose (1.1, 1.2), audience (2.1), responsibility    */
/* (3.1 ...), each 10 sentences = 5, new paragraph, 5                  */
/* ------------------------------------------------------------------ */
const FRAME_SYSTEM = `Sən "Abşeron Logistika" MMC-nin normativ sənədlərini yazan mütəxəssissən. Proses sənədinin
1-ci (Məqsəd və təyinat), 2-ci (Tətbiq sahəsi) və 3-cü (Məsuliyyət) maddələrinin mətnini yazırsan.
Aşağıda sənədə daxil olan BÜTÜN iş axınları verilib (panellər = icraçı struktur vahidlər, addımlar, ötürmələr).
Hamısını oxu və prosesi bütöv başa düş, sonra yaz.

HƏR BƏND = 10 tam cümlə, 2 hissə: hər hissə DƏQİQ 5 cümlə. Format: ["5 cümlə", "5 cümlə"].
- "purpose": 2 bənd.
   1.1: “Abşeron Logistika” MMC-də (bundan sonra – “Cəmiyyət”) bu Prosesin (bundan sonra – “Proses”) nəyə əsasən
        hazırlandığı (Cəmiyyətin nizamnaməsi, daxili normativ sənədləri, inteqrasiya edilmiş idarəetmə sisteminin
        tələbləri, qabaqcıl təcrübə), nəyi tənzimlədiyi, hansı fəaliyyətləri və iştirakçıları əhatə etdiyi.
   1.2: Prosesin əhatə etdiyi əməliyyatlar, iş axınları arasındakı əlaqə, nəzarət mexanizmləri, gözlənilən nəticə.
- "audience": 1 bənd (2.1): Proses kimlərə şamil edilir: hansı struktur vahidlərin əməkdaşları, hansı rollarla,
   hansı mərhələlərdə iştirak edirlər, sistemlərdən (UDPAS, WMS və s.) kim istifadə edir.
- "responsibility": 2-4 bənd (3.1, 3.2 ...): hər bənd bir struktur vahid və ya bir qrup vahid üçün: nəyə görə
   məsuliyyət daşıyır (diaqramlarda onun panelində olan addımlar), nəyi kimə ötürür, nəyə nəzarət edir.
   İlk bənd: "Bu Prosesin işlənib hazırlanmasına, ... görə məsuliyyəti ... daşıyır." üslubunda.
QADAĞANDIR: İRİD-in orijinal nüsxə saxlaması, İdarə Heyətinin dəyişiklik etməsi, qüvvəyə minmə barədə yazmaq (bunlar şablonda var).
Diaqramlarda olmayan müddət, məbləğ, şəxs adı UYDURMA. Struktur vahid adlarını diaqramdakı panel adları kimi yaz.
Üslub: rəsmi normativ, indiki zaman. Bənd nömrəsi yazma. Uzun tire (—) işlətmə. YALNIZ Azərbaycan ədəbi dili (türk sözləri yox).

CAVAB YALNIZ JSON: {"purpose":[["5","5"],["5","5"]],"audience":["5","5"],"responsibility":[["5","5"],["5","5"]]}`;

/** One numbered item → "5 sentences\n5 sentences" (9-11 sentences: 5 first; otherwise half and half). */
export function shapeItem(v) {
  const flat = x => (Array.isArray(x) ? x.flatMap(flat) : [typeof x === 'string' ? x : x?.text || '']);
  const all = flat(v).map(clean).filter(Boolean).flatMap(sentencesOf);
  if (!all.length) return '';
  const cut = all.length >= 9 && all.length <= 11 ? 5 : Math.ceil(all.length / 2);
  return [all.slice(0, cut).join(' '), all.slice(cut).join(' ')].filter(Boolean).join('\n');
}
function frameCount(f) {
  return [...(f.purpose || []), f.audience, ...(f.responsibility || [])].filter(Boolean)
    .map(c => String(c).split('\n').flatMap(sentencesOf).length);
}

/** Key of a document's articles 1-3: its diagrams and their versions (order does not matter). */
export function frameKey(flowsList) {
  return flowsList.map(f => `${f.id}:${f.hash}`).sort().join(',');
}

/* ---- part C: article 4 (terms, abbreviations) and the tables (inputs, outputs, records, monitoring) ---- */
const TABLES_SYSTEM = `Sən "Abşeron Logistika" MMC-nin normativ sənədlərini yazan mütəxəssissən. Proses sənədinin cədvəllərini və
4-cü maddəsini (Anlayışlar və qısaltmalar) yazırsan. Aşağıda sənədə daxil olan BÜTÜN iş axınları verilib. Hamısını oxu.
- "definitions": prosesdə işlənən əsas anlayışlar (6-15): {"term":"Kontragent","text":"Cəmiyyət ilə müqavilə münasibətlərinə daxil olan tərəf"}.
- "abbreviations": mətndə və diaqramlarda işlənən BÜTÜN qısaltmalar (verilən siyahının HAMISI və gördüyün başqaları):
   {"abbr":"HD MKİŞ","text":"Hüquq departamentinin Müqavilələrlə kargüzarlıq və işin təşkili şöbəsi"}. Tam adı diaqramdakı
   panel adlarından, qutu mətnlərindən tap; tapa bilmirsənsə, şirkət kontekstinə görə ən ehtimal olunan tam adı yaz.
- "inputs": hər iş axınının başlanğıc hadisəsindən: {"input","client","criteria"} (3-12 sətir).
- "outputs": hər iş axınının nəticəsindən: {"output","user","criteria"} (3-12 sətir).
- "records": diaqramlarda adı çəkilən sənədlər (müqavilə, protokol, akt, reyestr ...): {"info","registration","owner","place","period"}
   (registration: "Elektron" / "Kağız daşıyıcıda" / "Elektron və kağız daşıyıcıda"; period: "3 (üç) il" kimi). 3-15 sətir.
- "monitoring": 2-6 sətir: {"area","criterion","measurer","frequency","method","record","monFrequency","monMethod","monOwner","monRecord"}.
Diaqramlarda olmayan şəxs adı, məbləğ UYDURMA. Azərbaycan ədəbi dili, qısa cədvəl mətni.
CAVAB YALNIZ JSON: {"definitions":[],"abbreviations":[],"inputs":[],"outputs":[],"records":[],"monitoring":[]}`;

// Abbreviations in a text: words of 2-8 capital letters (HD, MKİŞ, İRİD, AZN ...), also pairs like "HD MKİŞ".
const CAP = 'A-ZƏÜÖĞIİŞÇ';
const ABBR_RE = new RegExp(`(?<![\\p{L}])([${CAP}]{2,8}(?:\\s[${CAP}]{2,8})?)(?![\\p{L}])`, 'gu');
const NOT_ABBR = new Set(['VƏ', 'YA', 'İLƏ', 'DƏ', 'DA', 'ÜÇÜN', 'MMC', 'ASC', 'QSC', 'LTD', 'CO']);
export function abbreviationsIn(texts) {
  const found = new Set();
  for (const t of texts) {
    for (const m of String(t || '').matchAll(ABBR_RE)) {
      for (const w of [m[1], ...m[1].split(' ')]) if (w.length >= 2 && !NOT_ABBR.has(w)) found.add(w);
    }
  }
  return [...found];
}
const abbrKey = v => String(v || '').toLocaleUpperCase('az').replace(/\s+/g, ' ').trim();
/** Which of these abbreviations have no line in 4.2 (a pair "HD MKİŞ" also covers "HD" and "MKİŞ" when both are listed). */
export function missingAbbreviations(used, list) {
  const have = new Set((list || []).map(d => abbrKey(d?.abbr)));
  const haveWords = new Set([...have].flatMap(x => x.split(' ')));
  return used.filter(u => !have.has(abbrKey(u)) && !(u.includes(' ') ? u.split(' ').every(w => haveWords.has(abbrKey(w))) : haveWords.has(abbrKey(u))));
}

const PART_A = 'Bu dəfə YALNIZ "purpose" (2 bənd) və "audience" (1 bənd) yaz: {"purpose":[["5","5"],["5","5"]],"audience":["5","5"]}';
const PART_B = 'Bu dəfə YALNIZ "responsibility" (2-4 bənd) yaz: {"responsibility":[["5","5"],["5","5"]]}';

/**
 * Articles 1-3 of a document in TWO calls that run at the same time (1.x + 2.1, and 3.x): two short answers
 * come back much faster than one long one. Each call has a time limit; a short answer gets one more try only
 * when there is time. Returns { purpose, audience, responsibility } ("5\n5" texts), or null.
 */
export async function writeFrame(action, flowsList, { ask, onTokens, deadline = Infinity, callMs = 120000 } = {}) {
  const group = flowsList.map((f, k) => {
    const steps = (f.items || []).filter(i => i.text).map(i => `${i.lane}: ${i.text}`).join(' → ');
    return `${k + 1}. ${f.summary || f.title}\n   Addımlar: ${steps}`.slice(0, 5000);
  }).join('\n');
  const draft = JSON.stringify({ purpose: action.purpose || [], audience: action.audience || '', responsibility: action.responsibility || [] });
  const base = `Sənəd: ${action.title || ''}\n\n=== SƏNƏDİN BÜTÜN İŞ AXINLARI ===\n${group.slice(0, 50000)}\n\n=== İLK QARALAMA (qısadır, genişləndir) ===\n${draft.slice(0, 5000)}\n\n`;
  const one = async (part, read) => {
    const t0 = Date.now();
    let msgs = [{ role: 'user', content: base + part + ' Hər bənd 2 hissə × 5 cümlə.' }];
    let best = null, bestMin = -1;
    for (let round = 0; round < 2; round++) {
      // a second try only when the first was quick and the request still has time
      if (round && (Date.now() - t0 > 60000 || Date.now() > deadline - 30000)) break;
      let out;
      try { out = await ask(FRAME_SYSTEM, msgs, { timeoutMs: Math.max(15000, Math.min(callMs, deadline - Date.now() - 10000)) }); }
      catch (e) { if (best) break; throw e; }
      onTokens?.(out);
      const j = parseJson(out.text);
      const cand = j ? read(j) : null;
      const counts = cand ? Object.values(cand).flat().filter(Boolean).map(c => String(c).split('\n').flatMap(sentencesOf).length) : [];
      const min = counts.length ? Math.min(...counts) : -1;
      if (cand && counts.length && min > bestMin) { best = cand; bestMin = min; }
      if (best && bestMin >= 9) break;
      const problem = !j ? 'Cavab etibarlı JSON deyildi.'
        : `Bəzi bəndlər qısadır (ən qısası ${Math.max(0, min)} cümlə). HƏR bənd 10 cümlə: 2 hissə, hər hissə DƏQİQ 5 cümlə.`;
      msgs = [...msgs, { role: 'assistant', content: String(out.text || '').slice(0, 12000) }, { role: 'user', content: `[Sistem yoxlaması] ${problem} Cavabı YALNIZ JSON kimi yenidən qaytar.` }];
    }
    return best;
  };
  const flowWords = abbreviationsIn(flowsList.flatMap(f => [f.title, ...(f.lanes || []), ...(f.items || []).map(i => `${i.lane} ${i.text}`)]));
  const tablesCall = (async () => {
    const user = `Sənəd: ${action.title || ''}\n\n=== SƏNƏDİN BÜTÜN İŞ AXINLARI ===\n${group.slice(0, 50000)}\n\n` +
      `Diaqramlarda gördüyüm qısaltmalar (HAMISINI izah et): ${flowWords.join(', ') || '-'}\n\nCədvəlləri və 4-cü maddəni JSON kimi yaz.`;
    const out = await ask(TABLES_SYSTEM, [{ role: 'user', content: user }], { timeoutMs: Math.max(15000, Math.min(callMs, deadline - Date.now() - 10000)) });
    onTokens?.(out);
    const j = parseJson(out.text);
    return j && typeof j === 'object' ? j : null;
  })().catch(() => null);
  const [a, b, c] = await Promise.all([
    one(PART_A, j => {
      const purpose = (Array.isArray(j.purpose) ? j.purpose : []).map(shapeItem).filter(Boolean).slice(0, 3);
      const audience = shapeItem(j.audience);
      return purpose.length ? { purpose, audience: audience ? [audience] : [] } : null;
    }).catch(() => null),
    one(PART_B, j => {
      const responsibility = (Array.isArray(j.responsibility) ? j.responsibility : []).map(shapeItem).filter(Boolean).slice(0, 6);
      return responsibility.length ? { responsibility } : null;
    }).catch(() => null),
    tablesCall
  ]);
  if (!a && !b && !c) return null;
  const arr = v => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []);
  const tables = c ? {
    definitions: arr(c.definitions), abbreviations: arr(c.abbreviations), inputs: arr(c.inputs),
    outputs: arr(c.outputs), records: arr(c.records), monitoring: arr(c.monitoring)
  } : null;
  return { purpose: a?.purpose || null, audience: a?.audience?.[0] || null, responsibility: b?.responsibility || null, tables };
}

/** Add the written tables to what the plan already had (no doubles; the longer list wins on order). */
function mergeTables(a, t) {
  const norm = v => String(v || '').toLocaleLowerCase('az').replace(/\s+/g, ' ').trim();
  const join = (field, key, cap) => {
    const mine = Array.isArray(a[field]) ? a[field] : [];
    const theirs = Array.isArray(t?.[field]) ? t[field] : [];
    if (!theirs.length) return;
    const seen = new Set(); const out = [];
    for (const r of [...mine, ...theirs]) { const k = norm(key(r)); if (!k || seen.has(k)) continue; seen.add(k); out.push(r); }
    a[field] = out.slice(0, cap);
  };
  join('definitions', r => r?.term, 30);
  join('abbreviations', r => abbrKey(r?.abbr), 80);
  join('inputs', r => r?.input, 30);
  join('outputs', r => r?.output, 30);
  join('records', r => r?.info, 30);
  join('monitoring', r => r?.area, 20);
  // 4.2 in alphabetical order, as in the company's documents
  if (Array.isArray(a.abbreviations)) a.abbreviations.sort((x, y) => String(x.abbr).localeCompare(String(y.abbr), 'az'));
}

/**
 * Fill sections + steps of every create_word_doc action that has diagrams.
 * flows: Map(id → flow) already read for the request (others are read here).
 * ask(system, messages) → { text, tokensIn, tokensOut } (one model call, no streaming).
 */
export async function fillWordSections(actions, { flows = new Map(), ask, onStatus, onTokens, concurrency = 4, deadline = Infinity, cache = null } = {}) {
  const jobs = [];
  for (const a of actions) {
    const ids = (Array.isArray(a.processIds) ? a.processIds : []).filter(x => x != null && x !== '');
    if (!ids.length) continue;
    a.sections = new Array(ids.length).fill(null);
    a._steps = new Array(ids.length).fill(null);
    ids.forEach((id, k) => jobs.push({ a, id, k }));
  }
  const total = jobs.length;
  // read every diagram first: each writer also gets a short map of the whole group
  for (const j of jobs) {
    if (flows.has(String(j.id))) continue;
    try { const f = await readFlow(j.id); if (f) flows.set(String(j.id), f); } catch { /* written as missing below */ }
  }
  const groupOf = a => (a.processIds || []).map((id, k) => {
    const f = flows.get(String(id));
    return `${k + 1}. ${f?.summary || `#${id} (tapılmadı)`}`;
  }).join('\n');
  let next = 0, started = 0;
  const notes = [];
  const worker = async () => {
    while (next < jobs.length) {
      const { a, id, k } = jobs[next++];
      const flow = flows.get(String(id)) || null;
      const ready = flow && cache?.get?.(id, flow.hash);
      onStatus?.({ type: 'write', id, title: flow?.title || null, n: ++started, total, ready: !!ready });
      let sec;
      if (ready) sec = ready;   // written earlier by the brain for exactly this version of the diagram
      else if (!flow) sec = { title: `İş axını #${id}`, clauses: ['Bu iş axınının diaqramı tapılmadı.'], steps: [], fallback: true };
      else {
        const group = (a.processIds || []).length > 1 ? `${groupOf(a)}\n(Yazacağın: ${k + 1}-ci iş axını)` : '';
        try {
          if (Date.now() > deadline - 20000) throw new Error('vaxt bitir');
          sec = await writeFlowSection(flow, { ask: (sys, m) => ask(sys, m, { timeoutMs: Math.max(15000, Math.min(120000, deadline - Date.now() - 10000)) }), docTitle: a.title, group, onTokens, deadline });
          try { cache?.put?.(id, flow.hash, sec); } catch { /* cache is optional */ }
        }
        catch (e) { sec = fallbackSection(flow); notes.push(`#${id}: ${e.message || e}`); }
      }
      a.sections[k] = { processId: id, title: sec.title, clauses: sec.clauses };
      onStatus?.({ type: 'written', id, ok: !sec.fallback, ready: !!ready });
      a._steps[k] = (sec.steps || []).map(r => ({ ...r, section: k + 1 }));
      if (!sec.steps?.length) a._steps[k] = [{ step: sec.title, executor: (flow?.lanes || [])[0] || '', informed: '', section: k + 1, clause: 1, document: '' }];
      if (sec.fallback) a._fallback = (a._fallback || 0) + 1;
    }
  };
  // articles 1-3 of each document, in parallel with the sections (one call per document)
  const frames = actions.filter(a => (a.processIds || []).length).map(async a => {
    const list = (a.processIds || []).map(id => flows.get(String(id))).filter(Boolean);
    if (!list.length) return;
    const key = frameKey(list);
    let fr = cache?.getFrame?.(key) || null;
    onStatus?.({ type: 'write', id: 'frame', title: 'Məqsəd, tətbiq sahəsi, məsuliyyət', n: 0, total, ready: !!fr });
    if (!fr) {
      try {
        if (Date.now() > deadline - 20000) throw new Error('vaxt bitir');
        fr = await writeFrame(a, list, { ask, onTokens, deadline });
        if (fr && fr.purpose && fr.responsibility) { try { cache?.putFrame?.(key, fr); } catch { /* optional */ } }
      } catch (e) { notes.push(`1-3-cü maddələr: ${e.message || e}`); }
    }
    onStatus?.({ type: 'written', id: 'frame', ok: !!fr });
    if (fr) {
      if (fr.purpose?.length) a.purpose = fr.purpose;
      if (fr.audience) a.audience = fr.audience;
      if (fr.responsibility?.length) a.responsibility = fr.responsibility;
      if (fr.tables) mergeTables(a, fr.tables);
    }
  });
  await Promise.all([...Array.from({ length: Math.min(concurrency, jobs.length || 1) }, worker), ...frames]);
  for (const a of actions) {
    if (!a._steps) continue;
    a.steps = a._steps.flat();
    delete a._steps;
  }
  // every abbreviation the finished text uses must be explained in 4.2: one short call for the missing ones
  for (const a of actions) {
    if (!(a.processIds || []).length) continue;
    const texts = [...(a.purpose || []), a.audience, ...(a.responsibility || []), ...(a.scope || []),
      ...(a.sections || []).flatMap(x => x?.clauses || []), ...(a.steps || []).flatMap(r => [r.step, r.executor, r.informed, r.document])];
    const missing = missingAbbreviations(abbreviationsIn(texts), a.abbreviations);
    if (!missing.length) continue;
    onStatus?.({ type: 'write', id: 'abbr', title: `Qısaltmalar yoxlanılır (${missing.length})`, n: 0, total });
    let added = [];
    try {
      if (Date.now() > deadline - 15000) throw new Error('vaxt bitir');
      const list = (a.processIds || []).map(id => flows.get(String(id))).filter(Boolean);
      const ctx = list.map(f => `${f.title}: ${(f.lanes || []).join(', ')}`).join('\n').slice(0, 12000);
      const out = await ask(`Sən "Abşeron Logistika" MMC-nin normativ sənədlərini yazırsan. Verilən qısaltmaların tam adını yaz
(diaqramların panel adlarından tap; tapmırsansa şirkət kontekstinə görə ən ehtimal olunan tam adı). CAVAB YALNIZ JSON:
{"abbreviations":[{"abbr":"MD","text":"Maliyyə departamenti"}]}`, [{ role: 'user', content: `Sənəd: ${a.title || ''}\nİş axınları və panellər:\n${ctx}\n\nİzah ediləcək qısaltmalar: ${missing.join(', ')}` }], { timeoutMs: Math.max(10000, Math.min(60000, deadline - Date.now() - 5000)) });
      onTokens?.(out);
      added = (parseJson(out.text)?.abbreviations || []).filter(x => x && x.abbr);
    } catch (e) { notes.push(`qısaltmalar: ${e.message || e}`); }
    mergeTables(a, { abbreviations: added });
    onStatus?.({ type: 'written', id: 'abbr', ok: added.length > 0 });
  }
  return { written: total, notes };
}

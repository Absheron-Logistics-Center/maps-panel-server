// pageBuild.js: a process map PDF of several pages is built ONE PAGE AT A TIME (1.8.29).
//
// Asked for the whole document in one answer, the model drew the first page and dropped the
// rest (a 4-page map came back with 13 of ~60 steps). So each page goes on its own:
//   1. build   that page's picture + text layer -> one create_diagram for that page only
//   2. check   the page as the app really draws it, next to the original page picture, plus the
//              list of step numbers of that page that are still missing -> corrected page
//   3. join    the checked pages become one diagram (import/mergePages.js, the same joining the
//              Visio import uses: lanes by name, page-end / page-start markers -> direct arrows)
// The result is one create_diagram carrying the ready diagram (a.diagram), offered as usual.
import { aiApi } from '../../api/aiClient.js';
import { toWireMessages } from './aiAttachments.js';
import { buildFromSpec } from './aiBuild.js';
import { mergePages } from '../../import/mergePages.js';
import { tidyDiagram } from './tidyLayout.js';

// a step number on a line of its own: 7, 10.1, B.1.2.1, C.1
const STEP_LINE = /^(\d{1,3}(?:\.\d{1,3}){0,4}|[A-Z](?:\.\d{1,3}){1,4})\.?$/;

/** The step numbers written on a page (from its text layer), in reading order. */
export function pageStepNumbers(text) {
  const out = [];
  for (const raw of String(text || '').split('\n')) {
    const t = raw.trim();
    if (STEP_LINE.test(t)) {
      const n = t.replace(/\.$/, '');
      if (!out.includes(n)) out.push(n);
    }
  }
  return out;
}

const BUILD_PROMPT = (k, n, nums, first) => [
  `[Səhifə ${k}/${n} qurulması] Bu daxili addımdır: sənəd səhifə-səhifə qurulur.`,
  `Əlavədəki şəkil sənədin YALNIZ ${k}-ci səhifəsidir; aşağıda həmin səhifənin mətn qatı var.`,
  'Bu səhifədəki HƏR ŞEYİ bir create_diagram action kimi qur, başqa səhifələrə toxunma:',
  '- Səhifədəki bütün addımlar, sənəddəki nömrələri ilə (id = sənəddəki nömrə: 7, 10.1, B.1.2.1, C.1). Nömrəsiz qutuya öz nömrəni vermə — onun id-si "x1", "x2" ... olsun.',
  nums.length ? `- Bu səhifənin nömrələri (hamısı olmalıdır): ${nums.join(', ')}.` : '',
  '- Panellər (sətirlər) səhifədəki adları və sırası ilə, yuxarıdan aşağı.',
  '- Qərarlar diamond, data/sənəd blokları parallelogram (siyahı mətni ilə), alt proses subprocess, başlanğıc/son pill.',
  '- Səhifə sonundakı / əvvəlindəki keçid nişanı (beşbucaq) type "offpage", mətni boş; ona gələn və ondan çıxan oxlar da olsun.',
  '- Bütün oxlar, ox etiketləri (Bəli / Xeyr / Mümkündür ...) və kəsik xətlər səhifədəki kimi.',
  `- title: "${first.title || ''}"${first.groupId != null ? `, groupId: ${first.groupId}` : ''}.`,
  '"ask" istifadə etmə, təkrar diaqram yoxlaması etmə: yalnız bu bir action-u qaytar.'
].filter(Boolean).join('\n');

const CHECK_PROMPT = (k, n, missing) => [
  `[Səhifə ${k}/${n} yoxlaması] Birinci şəkil sənədin ${k}-ci səhifəsidir, ikinci şəkil sənin həmin səhifə üçün qurduğun diaqramın proqramda REAL görünüşüdür.`,
  'Hissə-hissə müqayisə et: addımlar və nömrələr, panellər və sırası, formalar, oxlar və etiketləri, kəsik xətlər, data blokları, keçid nişanları.',
  missing.length ? `Diaqramda HƏLƏ OLMAYAN nömrələr (hamısını yerinə əlavə et): ${missing.join(', ')}.` : 'Bütün nömrələr diaqramda var.',
  'Düzəldilmiş TAM create_diagram action-u qaytar (yalnız bu səhifə). Hər şey uyğundursa eyni action-u qaytar. "ask" istifadə etmə.'
].join('\n');

const pageImage = (pdf, p) => ({
  kind: 'image', name: `${pdf.name || 'sənəd'} — səhifə ${p.n}.jpg`, mime: 'image/jpeg', data: p.image, source: 'page'
});

async function ask(messages, ctx, opts) {
  let raw = '';
  const provider = !opts.model || opts.model === 'auto' ? 'auto' : String(opts.model).split(':')[0];
  const wire = toWireMessages(messages, { provider, maxBytes: opts.maxBytes || 4 * 1024 * 1024 });
  const res = await aiApi.chatStream(wire, ctx, {
    model: opts.model || 'auto', thinking: opts.thinking || 'low', signal: opts.signal, chatId: opts.chatId,
    // live view (live/LiveStage.jsx): the page's answer as Gemini writes it
    onDelta: t => { raw += t; opts.onRaw?.(raw); }, onThought: () => {}, onReset: () => { raw = ''; opts.onRaw?.(''); }, onStatus: () => {}
  });
  return (res.actions || []).find(a => a.type === 'create_diagram' || a.type === 'generate_diagram') || null;
}

/**
 * pdf: the attachment ({ name, pages:[{ n, text, image }] }), first: the model's own
 * create_diagram (title / subtitle / folder). Returns the joined create_diagram or null.
 */
export async function buildByPages({ pdf, first, ctx, model, thinking, signal, chatId, maxBytes, onStatus, onPage, onLive, preview }) {
  const pages = (pdf?.pages || []).filter(p => p.image);
  if (pages.length < 2) return null;
  const opts = { model, thinking, signal, chatId, maxBytes, onRaw: t => onLive?.('pageRaw', t) };
  const built = [];
  for (const p of pages) {
    if (signal?.aborted) return null;
    const k = p.n, n = pages.length;
    const nums = pageStepNumbers(p.text);
    onStatus?.(`Səhifə ${k}/${n} qurulur…`);
    onPage?.({ k, n, phase: 'build' });
    onLive?.('page', { k, n, phase: 'build' });
    const buildMsg = { role: 'user', content: `${BUILD_PROMPT(k, n, nums, first)}\n\n[Səhifə ${k} mətni]\n${p.text || ''}`, attachments: [pageImage(pdf, p)] };
    let act = await ask([buildMsg], ctx, opts);
    if (!act) { onStatus?.(`Səhifə ${k}/${n}: cavab alınmadı, yenidən…`); act = await ask([buildMsg], ctx, opts); }
    if (!act) return null;
    // check against the page picture, up to twice while numbers are still missing
    for (let round = 0; round < 2; round++) {
      const have = new Set((act.nodes || []).map(x => String(x.id)));
      const missing = nums.filter(x => !have.has(x));
      if (round > 0 && !missing.length) break;
      let shot = null;
      try { shot = await preview(act); } catch { /* no picture: still send the numbers */ }
      onStatus?.(`Səhifə ${k}/${n} yoxlanılır…`);
      onPage?.({ k, n, phase: 'check' });
      onLive?.('page', { k, n, phase: 'check' });
      const checkMsg = { role: 'user', content: CHECK_PROMPT(k, n, missing), attachments: [pageImage(pdf, p), ...(shot ? [shot] : [])] };
      const fixed = await ask([buildMsg, { role: 'assistant', content: JSON.stringify({ actions: [act] }) }, checkMsg], ctx, opts);
      if (fixed?.nodes?.length) act = fixed;
      if (!missing.length) break;
    }
    const spec = buildFromSpec(act);
    // ids that are not numbers of this page were made up: they give way when joining, show no number
    const own = new Set(nums);
    const autoIds = spec.nodes.map(x => String(x.id)).filter(id => !own.has(id));
    spec.nodes.forEach(x => { if (!own.has(String(x.id))) x.hideNum = true; });
    onPage?.({ k, n, phase: 'done', steps: spec.nodes.length });
    onLive?.('pageDone', { k, n, spec: act });
    built.push({ key: `p${k}`, name: `Səhifə ${k}`, title: act.title || first.title || '', diagram: spec, autoIds, notes: [], warnings: [] });
  }
  onStatus?.('Səhifələr birləşdirilir…');
  onPage?.({ k: pages.length, n: pages.length, phase: 'join' });
  const merged = mergePages(built);
  // the joined pages in clean flow columns, arrows drawn fresh
  merged.diagram = await tidyDiagram(merged.diagram);
  return {
    type: 'create_diagram',
    title: first.title || built[0].title,
    subtitle: first.subtitle || '',
    ...(first.groupId != null ? { groupId: first.groupId } : {}),
    ...(first.groupRef != null ? { groupRef: first.groupRef } : {}),
    ...(first.groupName ? { groupName: first.groupName } : {}),
    diagram: { ...merged.diagram },
    pagesBuilt: built.length
  };
}

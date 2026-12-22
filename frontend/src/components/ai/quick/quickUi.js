// quickUi.js: commands for what is on the screen right now (1.9.25), done in the browser without Gemini.
//
//   - the open window (rename, new folder, a comment): "saxla", "ləğv et", "bağla", "adı Logistika olsun",
//     "cavab yaz Sabah baxaram", "həll olundu", "şərhi sil"
//   - the page's buttons, by the words in quickWords.js ACT.ui: "redaktə et", "tam en", "oxlar", "paylaş" …
//   - the search box: "gömrük axtar", "axtar 3.2", "axtarışı təmizlə", "axtar" -> asks "Nə axtarım?"
//   - anything visible, by its name, with "aç / bas / seç": "hüquq dep aç", "rəng seçimini aç" …
//     (folders, buttons, tabs, menu items; renamed labels too, because it reads the screen). Delete / archive /
//     log-out buttons are never pressed this way: those go through the confirm card (quickActions.js).
// The Gemini panel itself is never touched.

import { ACT } from './quickWords.js';
import { plain, fold, clean, split, wordIs, isFiller, bestName, quickExtras } from './quickCommands.js';

const PANEL = '.aip, .aip-wrap, .aip-root, .vsr, .ai-trigger, [data-ai-panel]';
const DANGER = /\b(sil|silin|arxiv|ləğv edilmiş|çıxış|delete|remove|archive|logout)\b/i;
const visible = el => {
  if (!el || !el.getBoundingClientRect) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const st = getComputedStyle(el);
  return st.visibility !== 'hidden' && st.display !== 'none' && Number(st.opacity) > 0.05;
};
const outside = el => !el.closest(PANEL);
const labelOf = el => String(el.getAttribute?.('aria-label') || el.getAttribute?.('title') || el.innerText || el.value || '').replace(/\s+/g, ' ').trim();
const textOf = el => String(el.innerText || el.getAttribute?.('aria-label') || el.getAttribute?.('title') || '').replace(/\s+/g, ' ').trim();

export function topDialog() {
  const all = [...document.querySelectorAll('[role="dialog"], [role="alertdialog"], dialog[open], .modal, .modal-card, [class*="modal-card"], .confirm-card')]
    .filter(d => visible(d) && outside(d));
  return all[all.length - 1] || null;
}
const CLICKABLE = 'button, [role="button"], a[href], [role="tab"], [role="menuitem"], [role="option"], summary, .group-head, .pill-chip, .row-title';
function clickables(root = document) {
  return [...root.querySelectorAll(CLICKABLE)].filter(e => visible(e) && outside(e) && !e.disabled && e.getAttribute('aria-disabled') !== 'true');
}
function findByLabels(root, labels) {
  const els = clickables(root);
  for (const l of labels) {
    const w = clean(l);
    const hit = els.find(e => { const t = clean(labelOf(e)); return t === w || t.startsWith(`${w} `); })
      || els.find(e => { const t = clean(textOf(e)); return t === w || t.startsWith(`${w} `); });
    if (hit) return hit;
  }
  return null;
}
function setValue(el, v) {
  const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}
export function searchBox() {
  return [...document.querySelectorAll('input')].filter(e => visible(e) && outside(e) && !e.disabled)
    .find(e => e.type === 'search' || /axtar|search|nömrə ilə|ad və ya/i.test(e.placeholder || '')) || null;
}
const textField = root => [...root.querySelectorAll('textarea, input[type="text"], input:not([type])')].filter(e => visible(e) && !e.disabled && !e.readOnly)[0] || null;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// cleaned word lists (+ the developer's own words)
let cache = { key: null };
function lists() {
  const ex = quickExtras();
  if (cache.key === ex) return cache;
  const more = path => { const v = path.split('.').reduce((o, k) => (o && o[k]) || null, ex); return Array.isArray(v) ? v : []; };
  const prep = (arr, path) => [...new Set([...arr, ...more(path)].map(clean))].filter(Boolean).map(split);
  cache = {
    key: ex,
    ui: ACT.ui.map(u => ({ ...u, phrases: prep(u.say, `ui.${u.id}`) })),
    open: prep([...ACT.verbs.open, 'bas', 'basın', 'klik', 'klikle', 'tıkla', 'seç', 'click', 'press', 'tap on', 'select', 'нажми', 'выбери'], 'verbs.open'),
    search: prep(ACT.verbs.search, 'verbs.search'),
    write: prep(ACT.write, 'write'),
    send: prep(ACT.send, 'send'),
    clear: prep(ACT.clear, 'clear'),
    nouns: prep(['düymə', 'düyməsi', 'button', 'bölmə', 'tab', 'menyu', 'qovluq', 'qrup', 'folder', 'pəncərə', 'axtarış', 'axtarışı', 'search'], 'nouns.ui')
  };
  return cache;
}

// tokens with their original spelling (for what is typed into a field)
function tokens(text) {
  const out = [];
  for (const raw of String(text || '').split(/\s+/).filter(Boolean)) {
    const words = split(plain(raw));
    words.forEach(w => out.push({ w: fold(w), orig: raw }));
  }
  return out;
}
// where a phrase occurs: [start, end) or null
function phraseAt(toks, phrase, from = 0) {
  for (let i = from; i + phrase.length <= toks.length; i++) {
    if (phrase.every((p, k) => (p.length <= 3 ? toks[i + k].w === p || toks[i + k].w.startsWith(p) && toks[i + k].w.length - p.length <= 3 : toks[i + k].w[0] === p[0] && wordIs(toks[i + k].w, p)))) return [i, i + phrase.length];
  }
  return null;
}
function firstOf(toks, phrases) {
  let best = null;
  for (const ph of phrases) { const at = phraseAt(toks, ph); if (at && (!best || at[0] < best[0] || (at[0] === best[0] && at[1] > best[1]))) best = at; }
  return best;
}
// the whole message is this phrase (+ "aç" and filler words)
function wholeIs(toks, phrase, extra) {
  const at = phraseAt(toks, phrase);
  if (!at) return false;
  return toks.every((t, i) => (i >= at[0] && i < at[1]) || isFiller(t.w) || extra.some(ph => ph.length === 1 && (t.w === ph[0] || wordIs(t.w, ph[0]))));
}
const origOf = (toks, a, b) => {
  const seen = []; for (let i = a; i < b; i++) if (!seen.length || seen[seen.length - 1] !== toks[i].orig) seen.push(toks[i].orig);
  return seen.join(' ').replace(/^["“«]+|["”»]+$/g, '').replace(/[.!,;:]+$/, '').trim();
};

// the scroller of the page: the biggest element that scrolls (the window when none)
function scroller() {
  const els = [...document.querySelectorAll('main, .page, .app-main, .content, [class*="scroll"], body *')].slice(0, 4000)
    .filter(e => outside(e) && e.scrollHeight > e.clientHeight + 40 && /(auto|scroll)/.test(getComputedStyle(e).overflowY) && visible(e));
  els.sort((a, b) => b.clientHeight * b.clientWidth - a.clientHeight * a.clientWidth);
  return els[0] || document.scrollingElement || document.documentElement;
}
async function doSpecial(what) {
  if (what === 'print') { setTimeout(() => window.print(), 150); return; }
  if (what === 'back') { window.history.back(); return; }
  if (what === 'forward') { window.history.forward(); return; }
  if (what === 'reload') { setTimeout(() => window.location.reload(), 300); return; }
  if (what === 'copyLink') { try { await navigator.clipboard.writeText(window.location.href); } catch { /* not allowed: nothing */ } return; }
  if (what.startsWith('key:')) {
    const key = what.slice(4);
    for (const type of ['keydown', 'keyup']) document.dispatchEvent(new KeyboardEvent(type, { key, code: key, bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key, code: key, bubbles: true }));
    return;
  }
  const sc = scroller();
  const step = Math.round((sc.clientHeight || window.innerHeight) * 0.7);
  const to = { scrollTop: 0, scrollBottom: sc.scrollHeight, scrollUp: sc.scrollTop - step, scrollDown: sc.scrollTop + step }[what];
  if (to != null) sc.scrollTo({ top: to, behavior: 'smooth' });
}

/**
 * null (not about the screen), or { reply, run: async () => line | void } or { reply, ask: { kind, prefix } }
 * hasNumbers: the message has numbers ("3.2-ni sil"): window words like "sil" are then left to quickActions.js
 */
export function matchUi(text, { hasNumbers = /\d/.test(String(text)), stage = 'all' } = {}) {
  if (typeof document === 'undefined') return null;
  const L = lists();
  const toks = tokens(text);
  if (!toks.length || toks.length > 14) return null;
  const dlg = topDialog();

  // 1. the open window
  if (dlg && stage !== 'page') {
    // "cavab yaz Sabah baxaram", "Logistika yaz", "adı Logistika olsun"
    const w = firstOf(toks, L.write);
    const nameIs = phraseAt(toks, ['adi']) || phraseAt(toks, ['ad']);
    const field = textField(dlg);
    if (field && (w || nameIs)) {
      let value = '';
      if (w && w[0] === 0) value = origOf(toks, w[1], toks.length);
      else if (w) value = origOf(toks, nameIs ? nameIs[1] : 0, w[0]);
      else value = origOf(toks, nameIs[1], toks.length).replace(/\s+(olsun|qoy|et|edin|be)$/i, '');
      value = value.replace(/^(adı|ad)\s+/i, '');
      if (value) {
        const sendIt = !!firstOf(toks, L.send) || (w && /cavab|reply|ответь/i.test(origOf(toks, w[0], w[1])));
        return {
          reply: sendIt ? 'Yazıb göndərirəm.' : `Yazıldı: "${value}".`,
          run: async () => {
            setValue(field, value);
            field.focus();
            if (sendIt) { await sleep(60); const b = findByLabels(dlg, ['Göndər', 'Send']); b?.click(); }
          }
        };
      }
    }
    for (const u of L.ui.filter(x => x.scope === 'dialog')) {
      if (u.id === 'dialogDelete' && hasNumbers) continue;
      if (!u.phrases.some(ph => wholeIs(toks, ph, L.open))) continue;
      const b = findByLabels(dlg, u.find);
      if (!b) continue;
      return { reply: u.reply, run: async () => { b.click(); } };
    }
  }

  if (stage === 'dialog') return null;
  // 2. the page's own buttons
  if (stage === 'buttons' || stage === 'all') {  for (const u of L.ui.filter(x => x.scope === 'page')) {
    if (!u.phrases.some(ph => wholeIs(toks, ph, L.open))) continue;
    if (u.do) return { reply: u.reply, run: async () => doSpecial(u.do) };
    let b = findByLabels(document, u.find);
    // the button is there but greyed out ("İrəli al" with nothing to redo): say so instead of asking Gemini
    if (!b) {
      const off = [...document.querySelectorAll(CLICKABLE)].find(e => outside(e) && visible(e) && (e.disabled || e.getAttribute('aria-disabled') === 'true')
        && u.find.some(l => { const t = clean(labelOf(e)); const w = clean(l); return t === w || t.startsWith(`${w} `); }));
      if (off) return { reply: `"${u.find[0]}" indi işləmir (məsələn, geri / irəli alınacaq dəyişiklik yoxdur).` };
    }
    if (!b && u.edit) {
      const edit = findByLabels(document, ['Redaktə et']);
      if (!edit) continue;
      return { reply: u.reply, run: async () => { edit.click(); await sleep(400); findByLabels(document, u.find)?.click(); } };
    }
    if (!b) continue;
    return { reply: u.reply, run: async () => { b.click(); } };
  }
  }
  if (stage === 'buttons') return null;

  // 3. the search box
  const s = firstOf(toks, L.search);
  const box = searchBox();
  if (s && box) {
    const rest = toks.map((t, i) => ({ t, i })).filter(({ t, i }) => !(i >= s[0] && i < s[1]) && !isFiller(t.w) && !L.nouns.some(n => n.length === 1 && wordIs(t.w, n[0])));
    const clearIt = firstOf(toks, L.clear) && rest.every(({ t }) => L.clear.some(c => c.length === 1 && wordIs(t.w, c[0])));
    if (clearIt) return { reply: 'Axtarış təmizləndi.', run: async () => { setValue(box, ''); } };
    if (!rest.length) return { reply: 'Nə axtarım?', ask: { kind: 'search' } };
    const q = origOf(toks, rest[0].i, rest[rest.length - 1].i + 1);
    return { reply: `Axtarılır: "${q}".`, run: async () => { setValue(box, q); box.scrollIntoView({ block: 'center', behavior: 'smooth' }); } };
  }

  // 4. anything visible by its name: "hüquq dep aç", "rəng seçimini aç", "Paylaşa bas"
  const v = firstOf(toks, L.open);
  if (v) {
    const said = toks.filter((t, i) => !(i >= v[0] && i < v[1]) && !isFiller(t.w) && !L.nouns.some(n => n.length === 1 && wordIs(t.w, n[0]))).map(t => t.w);
    if (!said.length || said.some(w => /\d/.test(w))) return null;
    const els = clickables(document).filter(e => !DANGER.test(labelOf(e)) && labelOf(e).length <= 80);
    // a folder row reads as its name only (not its number, count and buttons)
    const nameOfEl = e => (e.classList?.contains('group-head') ? (e.querySelector('.group-name, .name, h3, h4, strong, span:not(.num)')?.innerText || textOf(e)) : labelOf(e));
    const hit = bestName(said, els, nameOfEl);
    if (!hit || hit.many || hit.score < 0.4) return null;
    const el = hit.item;
    return {
      reply: `${nameOfEl(el).split('\n')[0].slice(0, 60)}: açılır.`,
      run: async () => { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); await sleep(120); el.click(); }
    };
  }
  return null;
}

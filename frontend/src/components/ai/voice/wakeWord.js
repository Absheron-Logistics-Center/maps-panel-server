// wakeWord.js: "Hey Gemini" opens the voice chat from any page (1.9.12).
//
// Chrome's own speech recognition (English, 1.9.16) listens in the background while the panel is open (on by default
// since 1.9.13; the admin can switch it off in the voice screen, remembered per browser). Only the wake word is looked
// for; nothing is sent to Gemini until it is heard. What is said right after it ("Hey Gemini,
// Anbar diaqramını aç") is handed to the voice chat as the first request.

import { aiApi } from '../../../api/aiClient.js';
import { openRing } from './wakeAudio.js';

const KEY = 'mp-hey-gemini';
const EVT = 'mp-hey-gemini';

export const wakeSupported = () =>
  typeof window !== 'undefined' && window.isSecureContext && !!(window.SpeechRecognition || window.webkitSpeechRecognition);

// on by default (1.9.13); only an admin who switched it off ('0') or refused the microphone stays off
export function wakeEnabled() {
  try { return localStorage.getItem(KEY) !== '0'; } catch { return true; }
}
export function setWakeEnabled(on) {
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* private mode */ }
  window.dispatchEvent(new Event(EVT));
}
export function onWakeSetting(fn) {
  window.addEventListener(EVT, fn);
  return () => window.removeEventListener(EVT, fn);
}

// How the recognisers write "Gemini" (Azerbaijani, Turkish, English, Russian): "Gemini", "Cemini",
// "Cəmini", "Jemini", "Ceminay", "ge mini", "джемини" … Each word is brought to a plain form
// (ə→e, ı→i, c/ç/j→g, cyrillic→latin) and compared with "gemini", one letter may differ (1.9.15).
const CYR = { д: 'd', ж: 'j', е: 'e', э: 'e', м: 'm', и: 'i', н: 'n', й: 'y', г: 'g', х: 'h', а: 'a' };
const plain = w => w.toLocaleLowerCase('az')
  .replace(/[деэжмийнгха]/g, ch => CYR[ch] || ch)
  .replace(/dʒ|dj|dzh/g, 'g').replace(/ə/g, 'e').replace(/ı/g, 'i').replace(/[cçj]/g, 'g').replace(/[^a-zəöüşğ0-9]/g, '');
function close(a, b) {                 // edit distance <= 1
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, diff = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++diff > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return diff + (a.length - i) + (b.length - j) <= 1;
}
const NAMES = ['gemini', 'geminay', 'geminai', 'gemmini'];
const isName = w => w.length >= 5 && w.length <= 8 && NAMES.some(n => close(w, n));
const GREET = new Set(['hey', 'hei', 'hay', 'hi', 'ey', 'ei', 'hə', 'salam', 'okay', 'ok', 'he']);

/** null, or { rest } with what was said after the wake word */
export function findWake(text) {
  const words = String(text || '').replace(/[’'`]/g, '').split(/[\s,.!?;:]+/).filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    const w = plain(words[i]);
    let end = -1;
    if (isName(w)) end = i;
    else if (i + 1 < words.length && isName(w + plain(words[i + 1]))) end = i + 1;     // "ge mini", "cem ini"
    if (end < 0) continue;
    // a bare "gemini" inside a long sentence about Gemini is not a call: it must start the sentence
    // or follow a greeting ("hey gemini", "salam gemini")
    if (i > 0 && !GREET.has(plain(words[i - 1])) && !GREET.has(words[i - 1].toLocaleLowerCase('az'))) continue;
    return { rest: words.slice(end + 1).join(' ').trim() };
  }
  return null;
}

const debug = () => { try { return localStorage.getItem('mp-hey-debug') === '1'; } catch { return false; } };

// 1.9.16: English. Chrome's Azerbaijani recogniser does not know "Hey" ("Hey Gemini" came out as
// "pəcimə"); the English one writes "Hey Gemini" exactly. The request itself is not taken from
// it: wakeAudio.js keeps the sound and Gemini writes it down in Azerbaijani.
const LANGS = ['en-US', 'en-GB'];
const BEFORE_MS = 2500;          // sound kept from before the moment the wake word was recognised

/**
 * Listens until the returned stop() is called. onWake(restPromise) is called as soon as the wake
 * word is heard; restPromise resolves with what was said after it, written down by Gemini from the
 * kept sound ('' when nothing; at most 16 s).
 * onError(code) reports a refused microphone; listening starts again after the next click or key.
 */
export function startWake(onWake, onError) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR || !window.isSecureContext) return () => {};
  let stopped = false, rec = null, lang = 0, timer = 0, fails = 0, waitGesture = false, offGesture = null;
  let catching = null;            // after the wake word: { resolve, timer } until the request is written down
  let ring = null;                // the last seconds of sound (wakeAudio.js)
  openRing().then(r => { if (stopped) r?.close(); else ring = r; });

  const finishCatch = (rest) => {
    if (!catching) return;
    clearTimeout(catching.timer);
    catching.resolve(rest || '');
    catching = null;
    stop();                       // the voice chat takes the microphone now
  };

  const start = () => {
    if (stopped) return;
    try {
      rec = new SR();
      rec.lang = LANGS[lang];
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 3;
    } catch { return; }
    rec.onresult = (e) => {
      fails = 0;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        let hit = null;
        for (let k = 0; k < r.length && !hit; k++) hit = findWake(r[k].transcript);
        if (!hit) continue;
        if (!catching) {
          let resolve;
          const rest = new Promise(res => { resolve = res; });
          catching = { resolve, timer: setTimeout(() => finishCatch(''), 16000) };
          const at = performance.now();
          if (debug()) console.info('[Hey Gemini] "Hey Gemini" eşidildi, halqa açılır | səs yazısı:', ring?.running ? 'var' : 'yox (səhifəyə bir dəfə klikləyin)');
          onWake(rest);
          if (ring?.running) {
            // what was said with the wake word, written down by Gemini (Azerbaijani)
            // you may pause after "Hey Gemini": the recording waits up to ~3 s for the request to start
            ring.captureFrom(at - BEFORE_MS, { minMs: 3000, silenceMs: 1500 })
              .then(blob => (blob ? aiApi.hear(blob) : { text: '' }))
              .then(({ text }) => {
                // drop the wake word, also when it was said twice ("Gemini. Gemini.")
                let request = String(text || '').trim();
                for (let g = findWake(request), n = 0; g && n < 4; g = findWake(request), n++) request = g.rest;
                request = request.replace(/^[,.!?\s]+/, '').trim();
                // only the name was caught: no request, the ring greets you and listens (in Azerbaijani)
                if (request.replace(/[^\p{L}\p{N}]/gu, '').length < 3) request = '';
                if (debug()) console.info('[Hey Gemini] Gemini yazdı (Azərbaycan dili):', JSON.stringify(text), '→ istək:', request ? JSON.stringify(request) : '(yoxdur, salamlayıb dinləyir)');
                finishCatch(request);
              })
              .catch(() => finishCatch(''));
          } else {
            catching.noAudio = true;      // no sound buffer (page not clicked yet): greet and listen
          }
        }
        if (r.isFinal && catching?.noAudio) finishCatch('');
      }
    };
    rec.onerror = (e) => {
      const code = e.error;
      if (code === 'language-not-supported' && lang < LANGS.length - 1) { lang += 1; return; }
      if (debug()) console.info('[Hey Gemini] xəta:', code);
      // Chrome may refuse before anyone clicked on the page: listen again after the next click / key
      if (code === 'not-allowed' || code === 'service-not-allowed') { waitGesture = true; onError?.(code); return; }
      if (code !== 'no-speech' && code !== 'aborted') fails += 1;
    };
    rec.onend = () => {
      rec = null;
      if (stopped) return;
      if (waitGesture) {
        const again = () => { window.removeEventListener('pointerdown', again, true); window.removeEventListener('keydown', again, true); waitGesture = false; if (!stopped) start(); };
        window.addEventListener('pointerdown', again, true);
        window.addEventListener('keydown', again, true);
        offGesture = again;
        return;
      }
      // Chrome ends a recognition now and then: start again (slower after repeated failures)
      timer = setTimeout(start, fails ? Math.min(30000, 1000 * 2 ** Math.min(fails, 5)) : 250);
    };
    try { rec.start(); if (debug()) console.info('[Hey Gemini] dinləyir:', rec.lang); } catch { timer = setTimeout(start, 1000); }
  };

  function stop() {
    stopped = true;
    if (offGesture) { window.removeEventListener('pointerdown', offGesture, true); window.removeEventListener('keydown', offGesture, true); offGesture = null; }
    ring?.close(); ring = null;
    clearTimeout(timer);
    try { rec?.abort(); } catch { /* already ended */ }
    rec = null;
  }

  start();
  // while the sentence after the wake word is still coming, keep listening until it ends (max 4 s):
  // finishCatch() hands it over and stops then
  return () => { if (!catching) stop(); };
}

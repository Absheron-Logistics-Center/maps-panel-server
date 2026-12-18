// liveBus.js: the chat (AiSidebar) tells the live view (LiveStage) what Gemini is writing (1.8.39).
// Events: 'turn' {folder} · 'raw' text · 'reset' · 'page' {k,n,phase} · 'pageRaw' text ·
// 'pageDone' {k,n,spec} · 'final' {diagram} · 'end' · 'close'; from the stage: 'shown' · 'stageClosed'
const subs = new Set();

export const liveBus = {
  emit(type, data) { for (const f of subs) { try { f(type, data); } catch (e) { console.warn('[live]', e); } } },
  subscribe(f) { subs.add(f); return () => subs.delete(f); }
};

// the stage says whether it is still showing steps ('shown' when it has shown all, 'stageClosed')
let busy = false;
export const setLiveBusy = (v) => { busy = !!v; };
export const liveBusy = () => busy;

export const LIVE_KEY = 'alm-ai-live';
export const liveOn = () => { try { return localStorage.getItem(LIVE_KEY) === '1'; } catch { return false; } };

/** Let the live cursor point and click before actions run; resolves when it is done (or after 8 s). */
export function livePoint(steps) {
  if (!steps.length) return Promise.resolve();
  const id = Math.random().toString(36).slice(2);
  return new Promise(resolve => {
    const off = liveBus.subscribe((type, data) => { if (type === 'pointDone' && data?.id === id) { off(); resolve(); } });
    setTimeout(() => { off(); resolve(); }, 8000);
    liveBus.emit('point', { steps, id });
  });
}

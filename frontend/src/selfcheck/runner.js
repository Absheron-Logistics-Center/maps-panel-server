// selfcheck/runner.js
// Runs every check of checks.js one after another (the screen stays usable: it pauses between
// checks), reports progress, and keeps the result on the server per interface version.
import { api } from '../api/client.js';
import { systemApi } from '../api/systemClient.js';
import { serverChecks, diagramChecks } from './checks.js';

/** the interface version this page was built for ('/ui/1.7.15/' → '1.7.15') */
export function myUiVersion() {
  const m = /\/ui\/([^/]+)\/?$/.exec(import.meta.env.BASE_URL || '');
  return m ? m[1] : 'dev';
}

const pause = () => new Promise(r => setTimeout(r, 0));
const MAX_PROBLEMS = 400;

// the diagrams to look at, with their Home numbers (2.1 …) for readable names
async function diagramsToCheck() {
  const list = await api.listProcesses();
  const items = Array.isArray(list) ? list : (list?.processes || list?.items || []);
  return items.filter(p => p && p.id != null && !p.archived).map(p => ({ id: p.id, title: p.title || `#${p.id}` }));
}

/**
 * Run all checks. onProgress({ done, total, ok, warn, fail, current }).
 * Returns { version, at, ms, total, ok, warn, fail, groups, problems }.
 */
export async function runSelfCheck({ onProgress, signal } = {}) {
  const t0 = performance.now();
  const version = myUiVersion();
  const res = { version, at: new Date().toISOString(), ms: 0, total: 0, ok: 0, warn: 0, fail: 0, groups: 0, problems: [] };
  const tally = (check, r) => {
    res.total++;
    res[r.status]++;
    if (r.status !== 'ok' && res.problems.length < MAX_PROBLEMS) res.problems.push({ group: check.group, name: check.name, status: r.status, detail: r.detail || '' });
  };
  const runOne = async (check) => {
    let r;
    try { r = await check.run(); } catch (e) { r = { status: 'fail', detail: `xəta: ${e?.message || e}` }; }
    if (!r || !r.status) r = { status: 'fail', detail: 'nəticə yoxdur' };
    tally(check, r);
  };

  // 1. server pages
  const srv = serverChecks();
  const diagrams = await diagramsToCheck().catch(() => []);
  // a rough total for the progress bar until each diagram is loaded (about 40 checks each)
  let estimate = srv.length + diagrams.length * 40;
  const report = (current) => onProgress?.({ done: res.total, total: Math.max(estimate, res.total), ok: res.ok, warn: res.warn, fail: res.fail, current });
  for (const c of srv) {
    if (signal?.aborted) break;
    report(`Server: ${c.name}`);
    await runOne(c);
  }
  res.groups = 1;

  // 2. every diagram (loaded a few at a time, checked one by one)
  for (let i = 0; i < diagrams.length && !signal?.aborted; i++) {
    const dg = diagrams[i];
    let d;
    try { d = await api.getProcess(dg.id); }
    catch (e) { tally({ group: dg.title, name: 'Açılır' }, { status: 'fail', detail: `yüklənmədi: ${e.message}` }); continue; }
    const label = d?.title || dg.title;
    const checks = diagramChecks(d, label);
    estimate += checks.length - 40;
    res.groups++;
    for (let k = 0; k < checks.length; k++) {
      if (signal?.aborted) break;
      if (k % 15 === 0) { report(label); await pause(); }
      await runOne(checks[k]);
    }
  }
  res.ms = Math.round(performance.now() - t0);
  res.aborted = !!signal?.aborted;
  report('');
  if (!res.aborted) await systemApi.saveSelfCheck(res).catch(() => {});
  return res;
}

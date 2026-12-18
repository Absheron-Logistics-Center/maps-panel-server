// diagramOps.js: diagram commands the assistant can run from ANY page (1.8.29).
//
// Before, "rename this", "move this to folder X" and "combine these workflows" worked only on
// the folder list (move / rename) or not at all (combine): on an open diagram the answer ended
// as "Naməlum əməliyyat". Folders and diagrams may be named instead of numbered: the model
// often knows the name, not the id, so names are matched here (folderMatch.js).
import { api } from '../../api/client.js';
import { folderByName, itemByTitle, normName } from './folderMatch.js';
import { mergePages } from '../../import/mergePages.js';
import { createDiagramAction } from './createDiagram.js';

async function listAll() {
  const data = await api.listProcesses();
  return {
    groups: (data.groups || []).map(g => ({ id: Number(g.id), name: g.name, parentId: g.parentId ?? null })),
    processes: (data.processes || []).map(p => ({ id: Number(p.id), title: p.title, groupId: p.groupId, archived: !!p.archived }))
  };
}

/** The folder an action points at: groupId when it exists, else groupName / folder / group by name. */
export function folderOf(a, groups) {
  const has = (id) => id != null && id !== '' && groups.some(g => Number(g.id) === Number(id));
  if (has(a.groupId)) return groups.find(g => Number(g.id) === Number(a.groupId));
  const named = a.groupName || a.folder || a.group || a.toFolder;
  return named ? folderByName(String(named), groups) : null;
}

/** A diagram by id, or by its title (exact, else the closest clear match). */
export function diagramOf(ref, processes) {
  if (ref == null || ref === '') return null;
  const live = processes.filter(p => !p.archived);
  if (/^\d+$/.test(String(ref))) return processes.find(p => p.id === Number(ref)) || null;
  const hit = itemByTitle(String(ref), live.map(p => ({ id: p.id, name: p.title || '' })));
  return hit ? live.find(p => p.id === Number(hit.id)) : null;
}

// when a name fits several diagrams (or none): the closest titles, so the assistant can ask
function closeTitles(ref, processes) {
  const q = normName(ref).split(' ').filter(w => w.length > 3).map(w => w.slice(0, 5));
  return processes.filter(p => !p.archived)
    .map(p => ({ p, s: q.filter(w => normName(p.title).includes(w)).length }))
    .filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 4).map(x => `"${x.p.title}"`);
}
const notFound = (what, ref, processes) => {
  const c = closeTitles(ref, processes);
  return new Error(`${what}: "${ref}".` + (c.length ? ` Uyğun ola bilənlər: ${c.join(', ')}. Hansını nəzərdə tutduğunu istifadəçidən soruş.` : ''));
};

/**
 * move_diagram / rename_diagram from anywhere. processId may be left out on a diagram page
 * (= the open one) or given as a title. Returns the log line.
 */
export async function moveRenameAction(a, { currentId = null, lists = null } = {}) {
  const { groups, processes } = lists || await listAll();
  const ref = a.processId ?? a.diagramId ?? a.diagram ?? a.processTitle ?? currentId;
  const proc = diagramOf(ref, processes) || (currentId != null ? processes.find(p => p.id === Number(currentId)) : null);
  if (!proc) throw notFound('Diaqram tapılmadı və ya bir neçəsinə uyğundur', ref ?? '', processes);
  const patch = {};
  if (a.title != null && String(a.title).trim()) patch.title = String(a.title).trim();
  if (a.subtitle != null) patch.subtitle = a.subtitle;
  const wantsMove = a.type === 'move_diagram' || a.groupId != null || a.groupName || a.folder || a.group || a.toFolder;
  let folder = null;
  if (wantsMove) {
    folder = folderOf(a, groups);
    if (!folder) throw new Error(`Qovluq tapılmadı: "${a.groupName || a.folder || a.group || a.toFolder || a.groupId}". Diaqram köçürülmədi.`);
    if (Number(folder.id) !== Number(proc.groupId)) patch.groupId = Number(folder.id);
  }
  if (!Object.keys(patch).length) {
    return folder ? `"${proc.title}" artıq "${folder.name}" qovluğundadır.` : 'Dəyişiləcək sahə göstərilmədi.';
  }
  await api.updateProcessMeta(proc.id, patch);
  const parts = [];
  if (patch.title) parts.push(`adı "${patch.title}" oldu`);
  if (patch.subtitle != null) parts.push('alt başlıq yeniləndi');
  if (patch.groupId != null) parts.push(`"${folder.name}" qovluğuna köçürüldü`);
  return { line: `"${proc.title}": ${parts.join(', ')}.`, id: proc.id, groupId: patch.groupId ?? null, title: patch.title ?? null };
}

const inOut = (d) => {
  const ins = new Map(), outs = new Map();
  for (const e of d.edges || []) {
    ins.set(String(e.to), (ins.get(String(e.to)) || 0) + 1);
    outs.set(String(e.from), (outs.get(String(e.from)) || 0) + 1);
  }
  return { ins, outs };
};

/**
 * Join several saved diagrams into ONE new diagram (the originals stay, unless archiveOriginals).
 * Lanes with the same name become one lane, the diagrams go left to right in the given order,
 * and the end of one is wired to the start of the next: the first diagram's end pill and the
 * next one's start pill are replaced by a direct arrow (join:false keeps them unconnected).
 * Step numbers of the first diagram stay; numbers that clash get the next free number.
 */
export async function mergeDiagramsAction(a, { currentId = null, lists = null } = {}) {
  const { groups, processes } = lists || await listAll();
  const refs = [...(a.processIds || a.diagrams || a.titles || [])];
  if (currentId != null && !refs.length) refs.push(currentId);
  const procs = [];
  for (const r of refs) {
    const p = diagramOf(r, processes);
    if (!p) throw notFound('Birləşdirmək üçün diaqram tapılmadı və ya bir neçəsinə uyğundur', r, processes);
    if (!procs.some(x => x.id === p.id)) procs.push(p);
  }
  if (procs.length < 2) throw new Error('Birləşdirmək üçün ən azı iki fərqli diaqram lazımdır.');
  const full = await Promise.all(procs.map(p => api.getProcess(p.id)));
  const join = a.join !== false;

  const list = full.map((p, k) => {
    // a copy, so the saved diagrams are never touched
    const d = { lanes: (p.lanes || []).map(l => ({ ...l })), nodes: (p.nodes || []).map(n => ({ ...n })), edges: (p.edges || []).map(e => ({ ...e })), width: p.width, height: p.height };
    if (join) {
      const { ins, outs } = inOut(d);
      const pill = (n) => n.type === 'pill';
      // the end pill of every diagram but the last, the start pill of every diagram but the first,
      // become the page-end / page-start markers mergePages turns into a direct arrow
      if (k < full.length - 1) {
        const ends = d.nodes.filter(n => pill(n) && ins.get(String(n.id)) && !outs.get(String(n.id)));
        if (ends.length === 1) Object.assign(ends[0], { type: 'offpage', text: '' });
      }
      if (k > 0) {
        const starts = d.nodes.filter(n => pill(n) && outs.get(String(n.id)) && !ins.get(String(n.id)));
        if (starts.length === 1) Object.assign(starts[0], { type: 'offpage', text: '' });
      }
    }
    return { key: `d${p.id}`, name: p.title, title: p.title, diagram: d, autoIds: [], notes: [], warnings: [] };
  });
  const merged = mergePages(list).diagram;

  const folder = folderOf(a, groups) || groups.find(g => Number(g.id) === Number(procs[0].groupId)) || null;
  const r = await createDiagramAction({
    title: a.title || procs.map(p => p.title).join(' + '),
    subtitle: a.subtitle || '',
    groupId: folder?.id ?? null,
    diagram: merged
  }, { groups, fallbackGroupId: procs[0].groupId });

  if (a.archiveOriginals) for (const p of procs) await api.archiveProcess(p.id);
  return {
    process: r.process,
    line: `${procs.length} diaqram birləşdirildi: "${r.process.title}" (${r.nodes} addım, ${r.edges} ox), "${r.groupName}" qovluğunda.`
      + (a.archiveOriginals ? ' Köhnələri arxivə köçürüldü.' : ' Köhnə diaqramlar yerində qaldı.')
  };
}

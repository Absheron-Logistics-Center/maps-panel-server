import { MoreVertical } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import ArchiveConfirm from './archiveConfirm/ArchiveConfirm.jsx';
import { LogoFull } from './Logo.jsx';
import HubBar from './hubBar/HubBar.jsx';
import {
  Search, Plus, Loader2, ChevronLeft,
  ChevronRight, ChevronDown, ChevronsDownUp, ChevronsUpDown,
  Folder, FolderOpen, FolderPlus, Edit3, GripVertical, Save, Check
} from './icons.jsx';
import { Archive, ArchiveRestore, FileSpreadsheet, Trash2, Copy, FileText, FileJson, FileDown, CirclePlus, PenLine, FileUp, Shapes } from 'lucide-react';
import ArchiveDownIcon from './ArchiveDownIcon.jsx';
import './homeArchive.css';
import RestoreDialog from './RestoreDialog.jsx';
import ArchiveSection from './ArchiveSection.jsx';
import { useMarquee, MarqueeLayer } from './MarqueeSelect.jsx';
import GroupExportDialog from './GroupExportDialog.jsx';
import { canHesabat } from '../access.js';
import { leave, expectArrival } from '../lib/motion.js';
import { loadScreenReport, downloadGroupHesabatExcel, downloadGroupHesabatWord } from './groupHesabat.js';
import { api, setToken, logActivityLogout } from '../api/client.js';
import NameModal from './NameModal.jsx';
import TitleEditButton from './TitleEditButton.jsx';
import { StatusControl, PROCESS_STATUS_META } from './Status.jsx';
import { importDiagramFromExcel, downloadTemplate } from './excel.js';
import { importDiagramFromJson } from './diagramExport.js';
import { useLabels } from '../labels/LabelsContext.jsx';
import { AiBinding, useAi } from './ai/AiHost.jsx';
import Collapse from '../feel/Collapse.jsx';
import { buildFromSpec } from './ai/aiBuild.js';
import { chooseSides } from './ai/aiRoute.js';
import { createDiagramAction } from './ai/createDiagram.js';
import { moveRenameAction, mergeDiagramsAction } from './ai/diagramOps.js';
import { folderByName, itemByTitle } from './ai/folderMatch.js';
import { exportDiagramToJson, exportDiagramToPdf } from './diagramExport.js';
import { downloadBlob, safeFileName } from './pdfFiles.js';
import { diagramToVsdx } from './export/vsdxWriter.js';
import { liftDrag } from '../dnd/dragLift.js';
import { orderRoots, rootNumber, inTestFolder, meIsDev } from './devTest/devTest.js';

function fmtTime(d) {
  const h = d.getHours();
  const m = d.getMinutes().toString().padStart(2, '0');
  const period = h >= 12 ? 'PM' : 'AM';
  const hh = (h % 12 || 12).toString().padStart(2, '0');
  return `${hh}:${m} ${period}`;
}
function fmtDate(d) {
  const dd = d.getDate().toString().padStart(2, '0');
  const mm = (d.getMonth() + 1).toString().padStart(2, '0');
  return `${dd}.${mm}.${d.getFullYear()}`;
}

// normalize a group's parentId to either null or a Number
function normPid(g) {
  return (g.parentId === undefined || g.parentId === null || g.parentId === 0)
    ? null
    : Number(g.parentId);
}

// A group and every ancestor above it, so a nested folder can be opened
// along with all the folders containing it.
function ancestorGroupIds(groupId, gs) {
  const ids = [];
  let cur = gs.find(g => Number(g.id) === Number(groupId));
  while (cur) {
    ids.push(cur.id);
    const pid = normPid(cur);
    cur = pid != null ? gs.find(g => Number(g.id) === pid) : null;
  }
  return ids;
}

// a page with a "W": the Word download in the folder menu
function WordIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M8 12.5l1.3 5 1.7-4.2 1.7 4.2 1.3-5" />
    </svg>
  );
}

export default function Home({ onOpen, onLogout, onBack, onOpenSheets, focusProcessId, onSwitchHub }) {
  const { t, tByText, rawByText, LabelPen } = useLabels();
  const [now, setNow] = useState(new Date());
  const [query, setQuery] = useState('');
  const [groups, setGroups] = useState([]);
  const [processes, setProcesses] = useState([]);
  const [archived, setArchived] = useState([]);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState({});   // groupId -> bool
  const [modal, setModal] = useState(null);        // see types below
  const [busy, setBusy] = useState(false);
  const [settings, setSettings] = useState(null);
  const [pendingArchive, setPendingArchive] = useState(null); // process id awaiting confirm
  const [restoreItem, setRestoreItem] = useState(null); // archived item in the restore dialog
  const [groupMenu, setGroupMenu] = useState(null);     // group id whose ⋯ menu is open
  const [exportFor, setExportFor] = useState(null);     // { group, format } for the download dialog
  const [hesabatBusy, setHesabatBusy] = useState(null); // group id whose hesabat is being downloaded
  const [copiedId, setCopiedId] = useState(null);
  const [armed, setArmed] = useState(null); // 'g:<id>' | 'p:<id>' — dragging only starts from the grip
  useEffect(() => {
    const off = () => setArmed(null);
    window.addEventListener('mouseup', off);
    return () => window.removeEventListener('mouseup', off);
  }, []);
  const selecting = () => !!(window.getSelection && String(window.getSelection()).trim());
  const { open: aiOpen, setOpen: setAiOpen } = useAi();
  const [sheetOptions, setSheetOptions] = useState([]);
  const searchInputRef = useRef(null);
  // ---- restoring position on return from a diagram (fix 15) ----
  const itemRefs = useRef({});         // processId -> row DOM node
  const [highlightId, setHighlightId] = useState(null);
  const restoredForRef = useRef(null); // last focusProcessId we already handled

  // ---- staged (unsaved) folder edits ----
  // Folder create/rename/move/delete/reorder are applied to local state only.
  // pristineGroupsRef holds the last-saved-from-server snapshot so "Save All"
  // can diff against it and send only what actually changed.
  const pristineGroupsRef = useRef([]);
  const pristineProcessesRef = useRef([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const tempIdRef = useRef(-1);
  function nextTempId() { return tempIdRef.current--; }
  function isTempId(id) { return typeof id === 'number' && id < 0; }
  // Set when an edit lands while saveAll() is already mid-request — tells
  // saveAll to immediately run itself again once the in-flight save
  // finishes, instead of the newer edit getting silently dropped.
  const pendingAutoSaveRef = useRef(false);

  // warn before leaving the tab with unsaved folder changes
  useEffect(() => {
    function onBeforeUnload(e) {
      if (!dirty) return;
      e.preventDefault();
      e.returnValue = '';
    }
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  // Auto-save staged folder changes (create/rename/move/reorder/delete) a
  // short moment after the last edit. This used to require a manual click
  // on "Hamısını yadda saxla" because every save was a GitHub commit
  // (rate-limited, so batching mattered). Writes now land straight on
  // local disk — there's no reason to make the admin do that by hand
  // anymore. The button still works too, as a manual/fallback trigger.
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => { saveAll(); }, 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, groups, processes]);

  // ---- drag & drop ordering ----
  const groupDrag = useRef(null);          // gid being dragged
  const [groupOver, setGroupOver] = useState(null);
  const itemDrag = useRef(null);           // { gid, id }
  const [itemOver, setItemOver] = useState(null); // { gid, id }

  const role = localStorage.getItem('role');
  const isViewer = role === 'viewer';
  const isAdmin = role === 'admin' || role === 'editor_2';
  const mq = useMarquee(isAdmin);
  const [mqBusy, setMqBusy] = useState(false);
  // What the selection really covers: top folders (a subfolder of a selected
  // folder is already inside it) and items that are not inside those folders.
  function selectionScope() {
    const gSel = new Set(mq.groupIds());
    const roots = [...gSel].filter(id => {
      let g = groups.find(x => x.id === id);
      while (g && g.parentId != null) { if (gSel.has(g.parentId)) return false; g = groups.find(x => x.id === g.parentId); }
      return !!groups.find(x => x.id === id);
    });
    const inFolders = new Set(roots.flatMap(id => collectDescendantGroupIds(id, groups)));
    const folderItems = processes.filter(p => inFolders.has(Number(p.groupId)));
    const items = mq.itemIds().map(id => processes.find(p => p.id === id)).filter(p => p && !inFolders.has(Number(p.groupId)));
    return { roots, inFolders, folderItems, items };
  }
  function describe({ roots, folderItems, items }) {
    return [items.length ? `${items.length} diaqram` : '', roots.length ? `${roots.length} qovluq (içində ${folderItems.length} diaqram)` : ''].filter(Boolean).join(' və ');
  }
  function dropFolders(roots, inFolders) {
    if (!roots.length) return;
    setGroups(prev => prev.filter(x => !inFolders.has(x.id)));
    setProcesses(prev => prev.filter(p => !inFolders.has(Number(p.groupId))));
    setDirty(true); // saved by auto-save; the backend archives what was inside
  }
  async function archiveSelected() {
    const sc = selectionScope();
    if (!sc.items.length && !sc.roots.length) return;
    if (!confirm(`${describe(sc)} arxivə köçürülsün?\nOradan bərpa etmək olar.`)) return;
    setMqBusy(true);
    // everything selected falls, one after another, then the list closes up
    const moves = [...sc.roots.map(g => `[data-sel="g:${g.id}"]`), ...sc.items.map(p => `[data-sel="p:${p.id}"]`)]
      .map((sel, i) => leave(sel, 'fall', { delay: i * 70 }));
    [...sc.items, ...sc.folderItems].forEach((p, i) => expectArrival(`[data-arch="${p.id}"]`, 'drop', { delay: Math.min(i, 8) * 110 }));
    try {
      for (const p of sc.items) await api.archiveProcess(p.id);
      await Promise.all(moves.map(m => m.done));
      const gone = new Set(sc.items.map(p => p.id));
      setProcesses(prev => prev.filter(p => !gone.has(p.id)));
      dropFolders(sc.roots, sc.inFolders);
      mq.clear();
      if (!sc.roots.length) await load();
    } catch (err) { moves.forEach(m => m.undo()); alert('Arxivə köçürülə bilmədi: ' + err.message); load(); }
    finally { setMqBusy(false); }
  }
  // 2.3.2: the number a diagram's card shows (folder number . position in the folder), as on the page
  function screenNumber(p) {
    const g = groups.find(x => Number(x.id) === Number(p.groupId));
    if (!g) return '';
    return `${groupNumber(g)}.${itemsOfGroup(g.id).indexOf(p) + 1}`;
  }
  // every diagram in the order the page shows them: a folder's subfolders first, then its own diagrams
  function diagramsInScreenOrder() {
    const out = [];
    const walk = (pid) => childGroupsOf(pid).forEach(g => { walk(g.id); itemsOfGroup(g.id).forEach(p => out.push(p)); });
    walk(null);
    return out;
  }
  // the hesabat rows of everything selected (folders with their subfolders, and single diagrams), in one Excel
  async function exportSelectedHesabat() {
    const sc = selectionScope();
    if (!sc.items.length && !sc.roots.length) return;
    setMqBusy(true);
    try {
      const picked = new Set([...sc.folderItems, ...sc.items].map(p => p.id));
      const diagrams = diagramsInScreenOrder().filter(p => picked.has(p.id));
      const folders = groups.filter(g => diagrams.some(p => Number(p.groupId) === Number(g.id)));
      const data = loadScreenReport({ folders, diagrams, numberOf: screenNumber, t, tByText });   // 2.3.2: only what the cards show
      if (!data.rows.length) { alert('Seçilənlərdə diaqram yoxdur.'); return; }
      const one = sc.roots.length === 1 && !sc.items.length ? groups.find(g => g.id === sc.roots[0]) : null;
      await downloadGroupHesabatExcel({ name: one ? one.name : `Seçilmiş ${sc.roots.length + sc.items.length}` }, data);
    } catch (err) { alert('Hesabat yüklənmədi: ' + (err.message || err)); }
    finally { setMqBusy(false); }
  }
  async function deleteSelected() {
    const sc = selectionScope();
    const all = [...sc.items, ...sc.folderItems];
    if (!all.length && !sc.roots.length) return;
    if (!confirm(`${describe(sc)} silinsin?\n\nSəhifədən götürülür; nüsxəsi silinənlər faylında (data / Mongo) saxlanılır.`)) return;
    setMqBusy(true);
    const moves = [...sc.roots.map(g => `[data-sel="g:${g.id}"]`), ...sc.items.map(p => `[data-sel="p:${p.id}"]`)]
      .map((sel, i) => leave(sel, 'trash', { delay: i * 70 }));
    try {
      for (const p of all) { await api.archiveProcess(p.id); await api.deleteArchivedProcess(p.id); }
      await Promise.all(moves.map(m => m.done));
      const gone = new Set(all.map(p => p.id));
      setProcesses(prev => prev.filter(p => !gone.has(p.id)));
      dropFolders(sc.roots, sc.inFolders);
      mq.clear();
      if (!sc.roots.length) await load();
    } catch (err) { moves.forEach(m => m.undo()); alert('Silinə bilmədi: ' + err.message); load(); }
    finally { setMqBusy(false); }
  }

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => { load(); }, []);
  useEffect(() => { api.getSettings().then(setSettings).catch(() => setSettings({})); }, []);

  // Restore position for the diagram we just came back from: open its
  // folder chain, scroll it into view, and highlight it for a couple
  // seconds so it's easy to spot again (fix 15).
  useEffect(() => {
    if (loading || focusProcessId == null) return;
    if (restoredForRef.current === focusProcessId) return;
    const proc = processes.find(p => String(p.id) === String(focusProcessId));
    if (!proc) return;
    restoredForRef.current = focusProcessId;

    const chain = ancestorGroupIds(proc.groupId, groups);
    if (chain.length) {
      setExpanded(prev => {
        const o = { ...prev };
        chain.forEach(id => { o[id] = true; });
        return o;
      });
    }
    setHighlightId(proc.id);
    const raf = requestAnimationFrame(() => {
      itemRefs.current[proc.id]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
    const timer = setTimeout(() => setHighlightId(null), 2000);
    return () => { cancelAnimationFrame(raf); clearTimeout(timer); };
  }, [loading, focusProcessId, processes, groups]);

  async function saveSettings(patch) {
    const next = await api.updateSettings(patch);
    setSettings(next);
  }

  // 2.2.27: only the first load shows the loading screen; a reload after archiving, restoring,
  // moving ... runs in the background, so the list never blinks or jumps
  const loadedOnce = useRef(false);
  async function load() {
    if (!loadedOnce.current) setLoading(true);
    setError('');
    try {
      const data = await api.listProcesses();
      const gs = data.groups || [];
      setGroups(gs);
      setProcesses(data.processes || []);
      setArchived((data.archived || []).filter(Boolean));
      // all groups start CLOSED the first time we see them
      setExpanded(prev => {
        const o = { ...prev };
        gs.forEach(g => { if (!(g.id in o)) o[g.id] = false; });
        return o;
      });
      pristineGroupsRef.current = gs.map(g => ({ id: g.id, name: g.name, parentId: normPid(g) }));
      pristineProcessesRef.current = data.processes || [];
      setDirty(false);
      setSaveError('');
      // All Sheets rows — group create uses Struktur adı; diaqram create uses unused rows
      try {
        const sheets = await api.listSheets('diagrams');
        setSheetOptions(sheets?.items || []);
      } catch {
        setSheetOptions([]);
      }
    } catch (e) {
      setError(e.message);
      if (e.status === 401) onLogout();
    } finally {
      loadedOnce.current = true;
      setLoading(false);
    }
  }

  function logout() {
    logActivityLogout();
    setToken(null);
    localStorage.removeItem('role');
    localStorage.removeItem('username');
    onLogout();
  }

  function toggleGroup(gid) {
    setExpanded(prev => ({ ...prev, [gid]: !prev[gid] }));
  }

  /* ---------- collapse / expand all (any depth) ---------- */
  const allGroupIds = groups.map(g => g.id);
  const allOpen = allGroupIds.length > 0 && allGroupIds.every(id => expanded[id]);
  function toggleCollapseAll() {
    setExpanded(() => {
      const o = {};
      allGroupIds.forEach(id => { o[id] = !allOpen; });
      return o;
    });
  }

  /* ---------- nested-group helpers ---------- */
  function childGroupsOf(parentId) {
    const p = parentId == null ? null : Number(parentId);
    const list = groups.filter(g => normPid(g) === p);
    // 1.9.43: the developer's test folders come after the normal ones (devTest.js)
    return p == null ? orderRoots(list) : list;
  }
  // Cancelled (Ləğv edilmiş) diagrams are hidden from this list entirely —
  // they stay reachable/editable only from the Sheets page.
  function itemsOfGroup(gid) {
    return processes.filter(p => p && Number(p.groupId) === Number(gid) && p.status !== 'cancelled');
  }
  function groupNumber(g) {
    const parts = [];
    let cur = g;
    while (cur) {
      const pid = normPid(cur);
      const siblings = childGroupsOf(pid);
      const idx = siblings.findIndex(s => s.id === cur.id);
      // top level: 1, 2 … for normal folders, T1, T2 … for test folders
      // 1.9.44: a person limited to some folders gets each folder's real number from the server
      parts.unshift(cur.realNo != null ? cur.realNo : pid == null ? rootNumber(cur, siblings) : idx + 1);
      cur = pid ? groups.find(x => Number(x.id) === pid) : null;
    }
    return parts.join('.');
  }
  function groupHasAnyItemsDeep(g) {
    if (itemsOfGroup(g.id).length > 0) return true;
    return childGroupsOf(g.id).some(cg => groupHasAnyItemsDeep(cg));
  }
  function groupHasMatchDeep(g) {
    if (itemsOfGroup(g.id).some(matches)) return true;
    return childGroupsOf(g.id).some(cg => groupHasMatchDeep(cg));
  }

  /* ---------- drag & drop: folders ---------- */
  const [draggingGroupId, setDraggingGroupId] = useState(null);

  function collectDescendantGroupIds(gid, groupList) {
    const ids = [gid];
    let frontier = [gid];
    while (frontier.length) {
      const kids = groupList.filter(x => frontier.includes(normPid(x)));
      const kidIds = kids.map(x => x.id);
      ids.push(...kidIds);
      frontier = kidIds;
    }
    return ids;
  }

  // reordering shows a line where the row will land: after the target when it is dragged
  // down the list, before it when dragged up (or when it comes from another folder)
  function groupDropSide(gid) {
    const order = groups.map(g => g.id);
    return order.indexOf(groupDrag.current) < order.indexOf(gid) ? 'drop-after' : 'drop-before';
  }
  function itemDropSide(gid, id) {
    const d = itemDrag.current;
    if (!d || Number(d.gid) !== Number(gid)) return 'drop-before';
    const ids = processes.filter(p => Number(p.groupId) === Number(gid)).map(p => p.id);
    return ids.indexOf(d.id) < ids.indexOf(id) ? 'drop-after' : 'drop-before';
  }
  function onGroupDragStart(e, gid) {
    if (isViewer) return;
    groupDrag.current = gid;
    setDraggingGroupId(gid);
    e.dataTransfer.effectAllowed = 'move';
    liftDrag(e, e.currentTarget);
  }
  function onGroupDragOver(e, gid) {
    if (itemDrag.current && groupDrag.current == null) {
      // a diagram over another folder's header: it can go into that folder
      if (Number(itemDrag.current.gid) === Number(gid)) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'move';
      if (groupOver !== gid) setGroupOver(gid);
      return;
    }
    if (groupDrag.current == null) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    if (groupOver !== gid) setGroupOver(gid);
  }
  function onGroupDrop(e, gid) {
    e.preventDefault();
    e.stopPropagation();
    if (itemDrag.current && groupDrag.current == null) {
      const d = itemDrag.current;
      itemDrag.current = null;
      setItemOver(null);
      setGroupOver(null);
      if (Number(d.gid) !== Number(gid)) moveToGroup(d.id, gid);
      return;
    }
    const from = groupDrag.current;
    groupDrag.current = null;
    setDraggingGroupId(null);
    setGroupOver(null);
    if (from == null || from === gid) return;
    const fromG = groups.find(g => g.id === from);
    const toG = groups.find(g => g.id === gid);
    if (!fromG || !toG) return;

    if (normPid(fromG) === normPid(toG)) {
      // same parent -> just reorder these siblings
      const order = groups.map(g => g.id);
      const fi = order.indexOf(from);
      const ti = order.indexOf(gid);
      if (fi < 0 || ti < 0) return;
      order.splice(ti, 0, order.splice(fi, 1)[0]);
      const next = order.map(id => groups.find(g => g.id === id));
      setGroups(next);
      setDirty(true);
      return;
    }

    // different parent -> dragging this folder onto another folder nests it
    // inside that folder. Anything already inside `fromG` (subgroups and
    // diagrams) stays linked to it by id, so it all moves along together.
    const descendantIds = collectDescendantGroupIds(from, groups);
    if (descendantIds.includes(toG.id)) {
      alert('Qrupu öz alt qrupunun içinə köçürmək olmaz.');
      return;
    }
    setGroups(prev => prev.map(g => g.id === from ? { ...g, parentId: toG.id } : g));
    setExpanded(prev => ({ ...prev, [toG.id]: true }));
    setDirty(true);
  }
  function onGroupDragEnd() { groupDrag.current = null; setDraggingGroupId(null); setGroupOver(null); }

  // Dropping a dragged folder on this zone (shown only while dragging a
  // nested folder) moves it back out to the top level.
  function onRootDragOver(e) {
    if (groupDrag.current == null) return;
    const fromG = groups.find(g => g.id === groupDrag.current);
    if (!fromG || normPid(fromG) === null) return; // already top-level
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (groupOver !== '__root__') setGroupOver('__root__');
  }
  function onRootDrop(e) {
    e.preventDefault();
    const from = groupDrag.current;
    groupDrag.current = null;
    setDraggingGroupId(null);
    setGroupOver(null);
    if (from == null) return;
    const fromG = groups.find(g => g.id === from);
    if (!fromG || normPid(fromG) === null) return;
    setGroups(prev => prev.map(g => g.id === from ? { ...g, parentId: null } : g));
    setDirty(true);
  }

  /* ---------- drag & drop: items inside a folder ---------- */
  function onItemDragStart(e, gid, id) {
    if (isViewer) return;
    e.stopPropagation();
    itemDrag.current = { gid, id };
    e.dataTransfer.effectAllowed = 'move';
    liftDrag(e, e.currentTarget);
  }
  function onItemDragOver(e, gid, id) {
    const d = itemDrag.current;
    if (!d) return;   // any folder: dropping in another folder moves the diagram there
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    if (!itemOver || itemOver.id !== id) setItemOver({ gid, id });
  }
  async function onItemDrop(e, gid, id) {
    const d = itemDrag.current;
    itemDrag.current = null;
    setItemOver(null);
    if (!d || d.id === id) return;
    e.preventDefault();
    e.stopPropagation();
    // dropped on a diagram of ANOTHER folder: it moves into that folder, at that place,
    // and takes that folder's numbering
    if (Number(d.gid) !== Number(gid)) { await moveToGroup(d.id, gid, id); return; }

    const groupIds = processes.filter(p => Number(p.groupId) === Number(gid)).map(p => p.id);
    const fi = groupIds.indexOf(d.id);
    const ti = groupIds.indexOf(id);
    if (fi < 0 || ti < 0) return;
    groupIds.splice(ti, 0, groupIds.splice(fi, 1)[0]);

    const byId = new Map(processes.map(p => [p.id, p]));
    let k = 0;
    const reordered = processes.map(p => {
      if (Number(p.groupId) !== Number(gid)) return p;
      const nid = groupIds[k++];
      return byId.get(nid) || p;
    }).filter(Boolean);

    setProcesses(reordered); // optimistic
    try { await api.reorderProcesses(Number(gid), groupIds); } catch { load(); }
  }
  function onItemDragEnd() { itemDrag.current = null; setItemOver(null); setGroupOver(null); }

  /** Move a diagram into another folder: before diagram `beforeId`, or at its end. */
  async function moveToGroup(id, gid, beforeId = null) {
    if (Number(gid) < 0) { alert('Bu qovluq hələ yadda saxlanmayıb, bir an sonra yenidən cəhd edin.'); return; }
    const moving = processes.find(p => p.id === id);
    if (!moving) return;
    const rest = processes.filter(p => p.id !== id);
    const moved = { ...moving, groupId: Number(gid) };
    let at = beforeId != null ? rest.findIndex(p => p.id === beforeId) : -1;
    if (at < 0) {   // after the folder's last diagram (or at the end)
      let last = -1;
      rest.forEach((p, i) => { if (Number(p.groupId) === Number(gid)) last = i; });
      at = last >= 0 ? last + 1 : rest.length;
    }
    const next = [...rest.slice(0, at), moved, ...rest.slice(at)];
    setProcesses(next);   // at once on screen
    setExpanded(prev => ({ ...prev, [gid]: true }));
    try {
      await api.updateProcessMeta(id, { groupId: Number(gid) });
      await api.reorderProcesses(Number(gid), next.filter(p => Number(p.groupId) === Number(gid)).map(p => p.id));
    } catch (err) { alert('Köçürülə bilmədi: ' + err.message); load(); }
  }

  /* ---------- group actions (staged locally, sent on Save All) ---------- */
  function saveGroupCreate({ name, devOnly }) {
    const parentId = modal?.parentId ?? null;
    const tempId = nextTempId();
    setGroups(prev => [...prev, { id: tempId, name, parentId: parentId || null, ...(devOnly && !parentId ? { devOnly: true } : {}) }]);
    setExpanded(prev => ({ ...prev, [tempId]: true }));
    setModal(null);
    setDirty(true);
  }
  function saveGroupRename({ name }) {
    const gid = modal.group.id;
    setGroups(prev => prev.map(g => g.id === gid ? { ...g, name } : g));
    setModal(null);
    setDirty(true);
  }
  async function deleteGroup(g) {
    const count = itemsOfGroup(g.id).length;
    const subCount = childGroupsOf(g.id).length;
    let msg = `"${g.name}" qovluğu siyahıdan götürülsün?`;
    if (count || subCount) {
      msg = `"${g.name}" qovluğu`
        + (subCount ? ` və ${subCount} alt qovluğu` : '')
        + ` siyahıdan götürülsün?`
        + (count ? ` İçindəki ${count} diaqram ARXİVƏ köçürüləcək (oradan bərpa etmək olar).` : '');
    }
    if (!confirm(msg)) return;
    const allIds = collectDescendantGroupIds(g.id, groups);
    // the folder falls; its diagrams land in the archive once it is saved
    processes.filter(p => allIds.includes(Number(p.groupId)))
      .forEach((p, i) => expectArrival(`[data-arch="${p.id}"]`, 'drop', { delay: Math.min(i, 8) * 110, within: 20000 }));
    await leave(`[data-sel="g:${g.id}"]`, 'fall').done;
    setGroups(prev => prev.filter(x => !allIds.includes(x.id)));
    setProcesses(prev => prev.filter(p => !allIds.includes(Number(p.groupId))));
    setDirty(true);
  }

  /* ---------- flush every staged folder change to the backend ---------- */
  async function doFlush() {
    const idMap = new Map(); // tempId -> real id
    const resolve = (id) => (isTempId(id) && idMap.has(id)) ? idMap.get(id) : id;

    // 1) create brand-new groups, parents before children, so a new
    //    subgroup's parentId (possibly itself a temp id) can be resolved.
    let remaining = groups.filter(g => isTempId(g.id));
    let guard = 0;
    while (remaining.length && guard++ < 50) {
      const ready = remaining.filter(g => g.parentId == null || !isTempId(g.parentId) || idMap.has(g.parentId));
      if (!ready.length) break; // shouldn't happen, safety valve
      for (const g of ready) {
        const parentId = g.parentId == null ? null : resolve(g.parentId);
        const created = await api.createGroup(g.name, parentId, g.devOnly === true);
        idMap.set(g.id, created.id);
      }
      remaining = remaining.filter(g => !idMap.has(g.id));
    }

    // 2) existing groups: rename / move as needed
    const pristineById = new Map(pristineGroupsRef.current.map(g => [g.id, g]));
    for (const g of groups) {
      if (isTempId(g.id)) continue;
      const before = pristineById.get(g.id);
      if (!before) continue;
      if (before.name !== g.name) {
        await api.renameGroup(g.id, g.name);
      }
      const newParentId = g.parentId == null ? null : resolve(g.parentId);
      if (before.parentId !== newParentId) {
        await api.moveGroup(g.id, newParentId);
      }
    }

    // 3) deleted groups — only call delete on the topmost deleted group in
    //    each removed subtree (backend cascades to subgroups + diagrams).
    const currentIds = new Set(groups.filter(g => !isTempId(g.id)).map(g => g.id));
    const deletedIds = pristineGroupsRef.current.filter(g => !currentIds.has(g.id)).map(g => g.id);
    const deletedSet = new Set(deletedIds);
    const deletedRoots = deletedIds.filter(id => {
      const g = pristineById.get(id);
      return !g.parentId || !deletedSet.has(g.parentId);
    });
    for (const gid of deletedRoots) {
      await api.deleteGroup(gid);
    }

    // 4) final sibling order — send the fully-resolved current order so
    //    display order matches exactly what was arranged locally.
    const finalOrder = groups.filter(g => !isTempId(g.id) || idMap.has(g.id)).map(g => resolve(g.id));
    await api.reorderGroups(finalOrder);

    return idMap;
  }

  async function saveAll() {
    // A save already in flight while another edit lands (e.g. auto-save
    // firing mid-request) — queue one more run right after this one
    // finishes instead of dropping the newer changes.
    if (saving) { pendingAutoSaveRef.current = true; return; }
    if (!dirty) return;
    setSaving(true);
    setSaveError('');
    try {
      await doFlush();
      await load();
    } catch (e) {
      setSaveError(e.message || 'Yadda saxlanmadı');
    } finally {
      setSaving(false);
      if (pendingAutoSaveRef.current) {
        pendingAutoSaveRef.current = false;
        saveAll();
      }
    }
  }

  // Discard every staged (unsaved) folder create/rename/move/delete and go
  // back to what's actually on the server.
  function cancelAll() {
    if (!dirty || saving) return;
    if (!confirm('Yadda saxlanmamış qovluq dəyişikliklərini ləğv etmək istəyirsiniz?')) return;
    setGroups(pristineGroupsRef.current.map(g => ({ ...g })));
    setProcesses(pristineProcessesRef.current.map(p => ({ ...p })));
    setExpanded(prev => {
      const o = { ...prev };
      pristineGroupsRef.current.forEach(g => { if (!(g.id in o)) o[g.id] = false; });
      return o;
    });
    setDirty(false);
    setSaveError('');
  }

  // A brand-new (unsaved) folder only exists locally — the backend needs a
  // real id before a diagram can be created inside it. Rather than leaving
  // the "add diagram" button disabled and confusing, silently save the
  // pending folder structure first, then continue with the real id.
  async function ensureGroupSaved(gid) {
    if (!isTempId(gid)) return gid;
    setSaving(true);
    setSaveError('');
    try {
      const idMap = await doFlush();
      await load();
      return idMap.get(gid) ?? null;
    } catch (e) {
      setSaveError(e.message || 'Yadda saxlanmadı');
      return null;
    } finally {
      setSaving(false);
    }
  }

  /* ---------- diagram actions ---------- */
  async function saveDiagramCreate({ name, subtitle, groupId, sheetId, status }) {
    setBusy(true);
    try {
      const payload = {
        title: name,
        subtitle,
        groupId: groupId || modal.groupId,
        width: 2200,
        height: 900,
        lanes: [],
        nodes: [],
        edges: []
      };
      if (sheetId != null) payload.sheetId = sheetId;
      if (status) payload.status = status;
      const p = await api.createProcess(payload);
      setModal(null);
      await load();
      onOpen(p.id);
    } catch (e) {
      alert('Xəta: ' + e.message);
    } finally { setBusy(false); }
  }
  async function importDiagramExcel(file, { groupId } = {}) {
    const data = await importDiagramFromExcel(file);
    const p = await api.createProcess({
      title: data.title,
      subtitle: data.subtitle || '',
      groupId: groupId || modal?.groupId,
      width: data.width || 2200,
      height: data.height || 900,
      lanes: data.lanes || [],
      nodes: data.nodes || [],
      edges: data.edges || [],
      ...(data.theme ? { theme: data.theme } : {})
    });
    setModal(null);
    await load();
    onOpen(p.id);
  }
  async function importDiagramJson(file, { groupId } = {}) {
    const data = await importDiagramFromJson(file);
    const p = await api.createProcess({
      title: data.title,
      subtitle: data.subtitle || '',
      groupId: groupId || modal?.groupId,
      width: data.width || 2200,
      height: data.height || 900,
      lanes: data.lanes || [],
      nodes: data.nodes || [],
      edges: data.edges || [],
      ...(data.theme ? { theme: data.theme } : {})
    });
    setModal(null);
    await load();
    onOpen(p.id);
  }
  // (1.8.29) "Diaqram yüklə" is gone: a Visio file sent to the assistant is converted and built there

  async function saveDiagramEdit({ name, subtitle, groupId }) {
    const proc = modal.proc;
    const moved = groupId != null && Number(groupId) !== Number(proc.groupId);
    await api.updateProcessMeta(proc.id, { title: name, subtitle, groupId });
    if (moved) {
      // a new folder picked here works like dragging it there: it goes to the end of
      // that folder and takes that folder's numbering
      const ids = processes.filter(x => x.id !== proc.id && Number(x.groupId) === Number(groupId)).map(x => x.id);
      try { await api.reorderProcesses(Number(groupId), [...ids, proc.id]); } catch { /* the list reload below shows the real order */ }
      setExpanded(prev => ({ ...prev, [groupId]: true }));
    }
    setModal(null);
    await load();
  }
  async function changeStatus(p, status) {
    setProcesses(prev => prev.map(x => x.id === p.id ? { ...x, status } : x));
    try { await api.setProcessStatus(p.id, status); }
    catch (err) { alert('Status dəyişdirilə bilmədi: ' + err.message); load(); }
  }

  /* ---------- archive (two-step: ask, then confirm) ---------- */
  function requestArchive(e, p) {
    e.stopPropagation();
    setPendingArchive(p.id);
  }
  function cancelArchive(e) {
    e.stopPropagation();
    setPendingArchive(null);
  }
  async function confirmArchive(e, p) {
    e.stopPropagation();
    const move = leave(`[data-sel="p:${p.id}"]`, 'fall');
    try {
      await api.archiveProcess(p.id);
      await move.done;
      setPendingArchive(null);
      expectArrival(`[data-arch="${p.id}"]`, 'drop');
      await load();
      setArchiveOpen(true);
    } catch (err) { move.undo(); alert('Arxivə köçürülə bilmədi: ' + err.message); }
  }
  // Delete from the archive: off the page; a copy stays in data/ + Mongo.
  async function deleteArchived(e, p) {
    e.stopPropagation();
    if (!confirm(`"${p.title || 'Diaqram'}" arxivdən silinsin?`)) return;
    const move = leave(`[data-arch="${p.id}"]`, 'trash');
    try {
      await api.deleteArchivedProcess(p.id);
      await move.done;
      setArchived(prev => prev.filter(x => x.id !== p.id));
    } catch (err) { move.undo(); alert('Silinə bilmədi: ' + err.message); }
  }
  // Opens the "where should it go back?" dialog
  function unarchiveProcess(e, p) {
    e.stopPropagation();
    setRestoreItem(p);
  }
  async function confirmRestore(target) {
    const p = restoreItem;
    setRestoreItem(null);                       // the window goes, so the row can be seen rising
    const move = leave(`[data-arch="${p.id}"]`, 'float');
    let r;
    try { r = await api.unarchiveProcess(p.id, target); }
    catch (err) { move.undo(); alert('Bərpa olunmadı: ' + err.message); return; }
    await move.done;
    expectArrival(`[data-sel="p:${p.id}"]`, 'rise');
    await load();
    const gid = r?.groupId;
    if (gid != null) {
      setExpanded(prev => ({ ...prev, [gid]: true }));
      setHighlightId(p.id);
      setTimeout(() => setHighlightId(null), 2500);
      requestAnimationFrame(() => setTimeout(() => itemRefs.current[p.id]?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 150));
    }
  }
  // 1.9.33: for the comments list (comments/jump): name a row ("p:<id>" / "g:<id>") and open
  // the folders around it so its pin can be shown
  useEffect(() => {
    const parse = sel => { const m = /^([pg]):(.+)$/.exec(String(sel || '')); return m ? { k: m[1], id: m[2] } : null; };
    const chainOf = gid => { const out = []; const seen = new Set(); let cur = gid;
      while (cur != null && !seen.has(Number(cur))) { seen.add(Number(cur)); const g = groups.find(x => Number(x.id) === Number(cur)); if (!g) break; out.push(g); cur = normPid(g); }
      return out; };
    window.__mpSel = {
      label(sel) {
        const s = parse(sel); if (!s) return '';
        if (s.k === 'g') return chainOf(s.id).reverse().map(g => g.name).join(' › ');
        const p = processes.find(x => String(x.id) === s.id); if (!p) return '';
        return [...chainOf(p.groupId).reverse().map(g => g.name), p.title || p.name || ""].filter(Boolean).join(' › ');
      },
      reveal(sel) {
        const s = parse(sel); if (!s) return false;
        const gid = s.k === 'g' ? normPid(groups.find(x => String(x.id) === s.id) || {}) : processes.find(x => String(x.id) === s.id)?.groupId;
        const chain = gid != null ? chainOf(gid) : [];
        if (chain.length) setExpanded(prev => { const o = { ...prev }; chain.forEach(g => { o[g.id] = true; }); return o; });
        return true;
      }
    };
    return () => { delete window.__mpSel; };
  }, [processes, groups]);
  // for the live cursors: the folders a diagram sits in (nearest first), to light up
  // the folder of a diagram someone has open when that folder is closed here
  useEffect(() => {
    window.__mpFoldersOf = (id) => {
      const p = processes.find(x => Number(x.id) === Number(id));
      const out = [];
      const seen = new Set();
      let gid = p?.groupId;
      while (gid != null && !seen.has(Number(gid))) {
        seen.add(Number(gid)); out.push(gid);
        const g = groups.find(x => Number(x.id) === Number(gid));
        gid = g ? normPid(g) : null;
      }
      return out;
    };
    return () => { delete window.__mpFoldersOf; };
  }, [processes, groups]);

  /* ---------- AI köməkçi ---------- */
  // Rebuilt on every turn (not memoised) so the model never reasons about a
  // group/process id that was renamed or deleted a moment ago.
  // Folders go in screen (tree) order with the same number the admin sees
  // next to them ("3.2") and their full path, so "put it in 3.2" or "inside
  // Gömrük" maps to the right id instead of a guessed one.
  function aiContext() {
    const byId = new Map(groups.map(g => [Number(g.id), g]));
    const pathOf = (g) => {
      const names = [];
      let cur = g; const seen = new Set();
      while (cur && !seen.has(cur.id)) { seen.add(cur.id); names.unshift(cur.name); const pid = normPid(cur); cur = pid != null ? byId.get(pid) : null; }
      return names.join(' / ');
    };
    const tree = [];
    const walk = (pid, depth) => {
      childGroupsOf(pid).forEach(g => {
        tree.push({
          id: g.id, no: groupNumber(g), name: g.name, path: pathOf(g), parentId: normPid(g), depth,
          subfolders: childGroupsOf(g.id).length,
          diagrams: processes.filter(p => Number(p.groupId) === Number(g.id)).length
        });
        walk(g.id, depth + 1);
      });
    };
    walk(null, 0);
    const noOf = new Map(tree.map(g => [Number(g.id), g.no]));
    let selection = null;
    try {
      const sg = mq.groupIds(), si = mq.itemIds();
      if (sg.length || si.length) selection = { groupIds: sg, processIds: si };
    } catch { /* no marquee */ }
    return {
      view: 'list',
      role,
      groups: tree,
      processes: processes.map(p => {
        const gno = noOf.get(Number(p.groupId)) || null;
        const idx = gno ? itemsOfGroup(p.groupId).indexOf(p) : -1;
        // "no" = the number the admin sees on the row (2.1, 2.2 ...): talk about diagrams by it, never by id
        return { id: p.id, no: idx >= 0 ? `${gno}.${idx + 1}` : null, title: p.title, subtitle: p.subtitle, groupId: p.groupId, groupNo: gno, status: p.status || null };
      }),
      // archived diagrams are not sent: for Gemini they do not exist (1.9.6)
      selection,
      openFolders: tree.filter(g => expanded[g.id]).map(g => g.id),
      note: 'Əsas səhifə hesabatdan AYRIDIR. Silmə = arxivə köçürmə; arxivdən silinən data-da saxlanılır.',
      unsavedFolderChanges: dirty,
      currentSearch: query || null,
      hint: 'Bu, diaqramların siyahı ekranıdır. Diaqramın daxili node-larını dəyişmək üçün əvvəlcə open_diagram istifadə et.'
    };
  }

  // Runs an approved batch against the server, one step after another, on a
  // working copy of the folder list — so a folder made in step 1 really exists
  // (with its real id) when step 2 puts 20 subfolders inside it. Folder
  // positions are applied exactly (first / after X / before X / last).
  async function runAiActions(actions) {
    const log = [];
    let needsReload = false;
    let openAfter = null;
    const touched = new Set();      // folders to show open afterwards
    const madeNew = [];             // ids of folders created now

    // anything still staged by hand goes to the server first
    if (dirty) {
      setSaving(true);
      try { await doFlush(); } catch (e) { log.push('Xəta: yadda saxlanmamış qovluq dəyişiklikləri göndərilmədi. ' + e.message); setSaving(false); return log; }
      setSaving(false);
      needsReload = true;
    }

    let gs = [];
    const fresh = async () => {
      const data = await api.listProcesses();
      gs = (data.groups || []).map(g => ({ id: Number(g.id), name: g.name, parentId: normPid(g) }));
    };
    const hasFolderWork = actions.some(a => /group|create_diagram|move_diagram|rename_diagram|unarchive/.test(a.type));
    if (hasFolderWork) await fresh();

    const refs = new Map();
    const gName = (id) => gs.find(g => g.id === Number(id))?.name || `#${id}`;
    const exists = (id) => gs.some(g => g.id === Number(id));
    // id | ref -> real id; undefined = not given, null = top level, NaN = broken
    function resolve(a, idKey, refKey) {
      if (a[refKey] != null && a[refKey] !== '') {
        const v = refs.get(String(a[refKey]));
        return v == null ? NaN : v;
      }
      if (!(idKey in a)) return undefined;
      if (a[idKey] === null || a[idKey] === '' || a[idKey] === 0) return null;
      const n = Number(a[idKey]);
      return exists(n) ? n : NaN;
    }
    let orderChanged = false;
    // put `ids` (in this order) at the asked spot among their siblings
    function place(ids, a) {
      const after = a.afterRef != null ? refs.get(String(a.afterRef)) : (a.afterGroupId != null ? Number(a.afterGroupId) : null);
      const before = a.beforeGroupId != null ? Number(a.beforeGroupId) : null;
      const first = a.position === 'first';
      if (after == null && before == null && !first) return; // default: last, already true for new ones
      const moving = ids.map(id => gs.find(g => g.id === id)).filter(Boolean);
      if (!moving.length) return;
      const pid = moving[0].parentId;
      const rest = gs.filter(g => !ids.includes(g.id));
      const sibs = rest.filter(g => g.parentId === pid);
      let at;
      if (after != null && sibs.some(g => g.id === after)) at = rest.findIndex(g => g.id === after) + 1;
      else if (before != null && sibs.some(g => g.id === before)) at = rest.findIndex(g => g.id === before);
      else if (first && sibs.length) at = rest.findIndex(g => g.id === sibs[0].id);
      else return;
      rest.splice(at, 0, ...moving);
      gs = rest;
      orderChanged = true;
    }
    function isInside(child, ancestor) {
      let cur = gs.find(g => g.id === child); const seen = new Set();
      while (cur && !seen.has(cur.id)) { if (cur.id === ancestor) return true; seen.add(cur.id); cur = gs.find(g => g.id === cur.parentId); }
      return false;
    }
    const where = (pid) => pid == null ? 'əsas siyahıda' : `"${gName(pid)}" içində`;

    for (const a of actions) {
      try {
        switch (a.type) {
          case 'create_group':
          case 'create_groups': {
            const names = a.type === 'create_groups'
              ? (Array.isArray(a.names) ? a.names : []).map(n => String(n || '').trim()).filter(Boolean)
              : [String(a.name || '').trim()].filter(Boolean);
            if (!names.length) { log.push('Xəta: qovluq adı verilməyib.'); break; }
            const pid = resolve(a, 'parentId', 'parentRef');
            if (Number.isNaN(pid)) { log.push(`Xəta: "${names[0]}" üçün göstərilən valideyn qovluq tapılmadı. Səhv yerə düşməsin deyə heç nə yaradılmadı.`); break; }
            const parent = pid ?? null;
            const ids = [];
            for (let k = 0; k < names.length; k++) {
              const g = await api.createGroup(names[k], parent);
              const id = Number(g.id);
              gs.push({ id, name: g.name, parentId: parent });
              ids.push(id);
              madeNew.push(id);
              const ref = a.type === 'create_groups' ? a.refs?.[k] : a.ref;
              if (ref != null) refs.set(String(ref), id);
            }
            place(ids, a);
            if (parent != null) touched.add(parent);
            log.push(names.length === 1
              ? `Qovluq yaradıldı: "${names[0]}", ${where(parent)}`
              : `${names.length} qovluq yaradıldı, ${where(parent)}`);
            needsReload = true;
            break;
          }
          case 'rename_group': {
            const gid = resolve(a, 'groupId', 'groupRef');
            if (gid == null || Number.isNaN(gid)) { log.push('Xəta: adı dəyişiləcək qovluq tapılmadı.'); break; }
            await api.renameGroup(gid, a.name);
            const g = gs.find(x => x.id === gid); if (g) g.name = a.name;
            log.push(`Qovluq adlandırıldı: "${a.name}"`);
            needsReload = true;
            break;
          }
          case 'move_group': {
            const gid = resolve(a, 'groupId', 'groupRef');
            if (gid == null || Number.isNaN(gid)) { log.push('Xəta: köçürüləcək qovluq tapılmadı.'); break; }
            const g = gs.find(x => x.id === gid);
            const pid = resolve(a, 'parentId', 'parentRef');
            if (Number.isNaN(pid)) { log.push(`Xəta: "${g?.name}" üçün hədəf qovluq tapılmadı, köçürülmədi.`); break; }
            if (pid !== undefined && pid !== g.parentId) {
              if (pid != null && (pid === gid || isInside(pid, gid))) { log.push(`Xəta: "${g.name}" öz alt qovluğunun içinə köçürülə bilməz.`); break; }
              await api.moveGroup(gid, pid);
              // a moved folder goes to the end of its new level unless told otherwise
              gs = [...gs.filter(x => x.id !== gid), { ...g, parentId: pid }];
              orderChanged = true;
              if (pid != null) touched.add(pid);
            }
            place([gid], a);
            log.push(`Qovluq köçürüldü: "${g.name}", ${where(pid === undefined ? g.parentId : pid)}`);
            needsReload = true;
            break;
          }
          case 'delete_group': {
            const gid = resolve(a, 'groupId', 'groupRef');
            if (gid == null || Number.isNaN(gid)) { log.push('Xəta: qovluq tapılmadı.'); break; }
            const r = await api.deleteGroup(gid);
            const gone = new Set([gid]);
            let grew = true;
            while (grew) { grew = false; gs.forEach(x => { if (x.parentId != null && gone.has(x.parentId) && !gone.has(x.id)) { gone.add(x.id); grew = true; } }); }
            gs = gs.filter(x => !gone.has(x.id));
            log.push(`Qovluq götürüldü${r?.archivedDiagrams ? `, ${r.archivedDiagrams} diaqram arxivə köçdü` : ''}.`);
            needsReload = true;
            break;
          }
          case 'create_diagram': {
            // groupId / groupRef first; a folder given by name (groupName) or none -> the shared rules
            let gid = resolve(a, 'groupId', 'groupRef');
            if (Number.isNaN(gid)) gid = undefined;
            const r = await createDiagramAction({ ...a, groupId: gid ?? null }, { groups: gs, fallbackGroupId: a.groupName || a.folder ? null : gs[0]?.id ?? null });
            touched.add(r.groupId);
            // the chat shows an "open" button under this line (AiSidebar: opens)
            log.push({ text: `Diaqram yaradıldı: "${r.process.title}", "${r.groupName}" qovluğunda, ${r.nodes} node, ${r.edges} əlaqə`, open: { id: r.process.id, title: r.process.title } });
            needsReload = true;
            openAfter = r.process.id;
            break;
          }
          case 'move_diagram':
          case 'rename_diagram': {
            // folder / diagram may be named instead of numbered; a folder made in this same batch
            // is still reached through groupRef
            const gidRef = a.groupRef != null ? resolve(a, 'groupId', 'groupRef') : a.groupId;
            const fresh = await api.listProcesses();
            const r = await moveRenameAction({ ...a, groupId: gidRef }, {
              lists: {
                groups: (fresh.groups || []).map(g => ({ id: Number(g.id), name: g.name })),
                processes: (fresh.processes || []).map(p => ({ id: Number(p.id), title: p.title, groupId: p.groupId, archived: !!p.archived }))
              }
            });
            if (typeof r === 'string') { log.push(r); break; }
            if (r.groupId != null) touched.add(r.groupId);
            log.push(r.line);
            needsReload = true;
            break;
          }
          case 'merge_diagrams': {
            const r = await mergeDiagramsAction(a);
            log.push({ text: r.line, open: { id: r.process.id, title: r.process.title } });
            needsReload = true;
            openAfter = r.process.id;
            break;
          }
          case 'export_diagram': {
            // one diagram from the list: found by id, by its list number ("4.2") or by its title; the
            // same downloads as the diagram's own panel (PDF / JSON) and the Visio file
            const fmt = ({ vsdx: 'visio', vsd: 'visio' })[String(a.format || 'pdf').toLowerCase()] || String(a.format || 'pdf').toLowerCase();
            const noOfP = (p) => {
              const g = groups.find(x => Number(x.id) === Number(p.groupId));
              if (!g) return null;
              const idx = itemsOfGroup(p.groupId).indexOf(p);
              return idx >= 0 ? `${groupNumber(g)}.${idx + 1}` : null;
            };
            let proc = processes.find(p => a.processId != null && Number(p.id) === Number(a.processId));
            const wantNo = a.processNo ?? a.no ?? (typeof a.processId === 'string' && /\./.test(a.processId) ? a.processId : null);
            if (!proc && wantNo != null) proc = processes.find(p => noOfP(p) === String(wantNo));
            if (!proc && (a.processTitle || a.title)) {
              const hit = itemByTitle(String(a.processTitle || a.title), processes.map(p => ({ id: p.id, name: p.title || '' })));
              proc = hit ? processes.find(p => Number(p.id) === Number(hit.id)) : null;
            }
            if (!proc) throw new Error(`Diaqram tapılmadı: "${wantNo ?? a.processId ?? a.processTitle ?? ''}". Heç nə yüklənmədi.`);
            const full = await api.getProcess(proc.id);
            if (fmt === 'pdf') exportDiagramToPdf(full, { orientation: a.orientation === 'portrait' ? 'portrait' : 'landscape' });
            else if (fmt === 'json') exportDiagramToJson(full);
            else if (fmt === 'visio') downloadBlob(await diagramToVsdx(full, { split: a.split !== false && a.onePage !== true }), `${safeFileName(full.title || 'diaqram')}.vsdx`);
            else throw new Error(`"${a.format}" formatı yoxdur. Olar: PDF, JSON, Visio.`);
            log.push(`${noOfP(proc) || ''} "${full.title}" ${fmt === 'visio' ? 'Visio faylı' : fmt.toUpperCase()} olaraq yükləndi${fmt === 'pdf' ? ' (çap pəncərəsində "PDF kimi saxla" seçin)' : ''}.`.trim());
            break;
          }
          case 'export_folder': {
            // the folder "Yüklə" menu itself: the same window (PDF / JSON / Visio) or the same report
            // (Excel / Word). The folder may be given by id, by its list number ("3") or by name.
            const fmt = ({ xlsx: 'excel', docx: 'word', vsdx: 'visio', vsd: 'visio' })[String(a.format || 'pdf').toLowerCase()] || String(a.format || 'pdf').toLowerCase();
            const gid = a.groupRef != null ? resolve(a, 'groupId', 'groupRef') : a.groupId;
            // the folders as the list shows them (their numbers come from the list order)
            let g = groups.find(x => Number(x.id) === Number(gid));
            if (!g && a.groupNo != null) g = groups.find(x => String(groupNumber(x)) === String(a.groupNo));
            if (!g && (a.groupName || a.folder)) {
              const hit = folderByName(String(a.groupName || a.folder), groups.map(x => ({ id: x.id, name: x.name })));
              g = hit ? groups.find(x => Number(x.id) === Number(hit.id)) : null;
            }
            if (!g) throw new Error(`Qovluq tapılmadı: "${a.groupNo ?? a.groupName ?? a.folder ?? a.groupId ?? ''}". Heç nə yüklənmədi.`);
            if (fmt === 'excel' || fmt === 'word') {
              if (!canHesabat('diagrams')) throw new Error('Hesabat yükləmək üçün icazəniz yoxdur.');
              await exportGroupHesabat(g, fmt);
              log.push(`"${groupNumber(g)} ${g.name}" qovluğunun hesabatı ${fmt === 'word' ? 'Word' : 'Excel'} olaraq yükləndi.`);
            } else if (fmt === 'pdf' || fmt === 'json' || fmt === 'visio') {
              setExportFor({ group: g, format: fmt });
              log.push(`"${groupNumber(g)} ${g.name}" üçün ${fmt === 'visio' ? 'Visio' : fmt.toUpperCase()} yükləmə pəncərəsi açıldı: diaqramları seçib "Yüklə" basın.`);
            } else {
              throw new Error(`"${a.format}" formatı yoxdur. Olar: PDF, JSON, Visio, Excel, Word.`);
            }
            break;
          }
          case 'archive_diagram':
            await api.archiveProcess(a.processId);
            log.push('Arxivə köçürüldü.');
            needsReload = true;
            break;
          case 'unarchive_diagram': {
            const gid = a.groupId != null || a.groupRef != null ? resolve(a, 'groupId', 'groupRef') : undefined;
            if (Number.isNaN(gid)) { log.push('Xəta: bərpa üçün qovluq tapılmadı.'); break; }
            await api.unarchiveProcess(a.processId, a.newGroupName ? { newGroupName: a.newGroupName } : (gid != null ? { groupId: gid } : {}));
            log.push('Arxivdən çıxarıldı.');
            needsReload = true;
            break;
          }
          case 'delete_archived':
            await api.deleteArchivedProcess(a.processId);
            log.push('Arxivdən silindi (data-da saxlanılır).');
            needsReload = true;
            break;
          case 'delete_diagram':
            await api.archiveProcess(a.processId);
            log.push('Diaqram arxivə köçürüldü (silinmir).');
            needsReload = true;
            break;
          case 'open_diagram':
            openAfter = a.processId;
            log.push('Diaqram açılır...');
            break;
          case 'open_sheets':
            // the "İş axışların hesabatı" card at the top of the list
            if (!onOpenSheets) throw new Error('Hesabat bu hesabla açılmır.');
            setTimeout(() => onOpenSheets(), 0);
            log.push('İş axışlarının hesabatı açılır...');
            break;
          case 'open_archive':
            // on this page: the archive of diagrams (the report's own archive is on the report page)
            setArchiveOpen(true);
            setTimeout(() => document.querySelector('[data-live="archive"]')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 50);
            log.push('Diaqram arxivi açıldı.');
            break;
          case 'open_group':
          case 'close_group': {
            // 1.9.25: open (expand) a folder, its parent folders too, and bring it into view
            const g = groups.find(x => String(x.id) === String(a.groupId));
            if (!g) { log.push('Qovluq tapılmadı.'); break; }
            const open = a.type === 'open_group';
            setExpanded(prev => {
              const o = { ...prev, [g.id]: open };
              if (open) { let pid = normPid(g); const seen = new Set(); while (pid != null && !seen.has(pid)) { seen.add(pid); o[pid] = true; const pg = groups.find(x => Number(x.id) === pid); pid = pg ? normPid(pg) : null; } }
              return o;
            });
            if (open) setTimeout(() => document.querySelector(`[data-sel="g:${g.id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 80);
            log.push(`${groupNumber(g)} ${g.name}: ${open ? 'açıldı' : 'bağlandı'}.`);
            break;
          }
          case 'set_status': {
            // 1.9.25: the row's status menu (Planlaşdırılır … Təsdiqlənmiş, Ləğv edilmiş)
            const wantNo = a.processNo != null ? String(a.processNo) : null;
            const all = processes.filter(Boolean);
            const p = all.find(x => String(x.id) === String(a.processId))
              || (wantNo ? all.find(x => { const g = groups.find(y => Number(y.id) === Number(x.groupId)); return g && `${groupNumber(g)}.${itemsOfGroup(x.groupId).indexOf(x) + 1}` === wantNo; }) : null);
            if (!p) { log.push(`Diaqram tapılmadı: ${wantNo || a.processId}`); break; }
            if (!PROCESS_STATUS_META[a.status]) { log.push(`Belə status yoxdur: "${a.status}"`); break; }
            await changeStatus(p, a.status);
            log.push(`"${p.title}" statusu: ${PROCESS_STATUS_META[a.status].default}.`);
            break;
          }
          case 'filter':
            setQuery(a.query || '');
            log.push(`Filtr tətbiq olundu: "${a.query}"`);
            break;
          case 'logout':
            logout();
            return log;
          default:
            log.push(`Naməlum əməliyyat: ${a.type}`);
        }
      } catch (err) {
        log.push(`Xəta (${a.type}): ${err.message || err}`);
      }
    }

    if (orderChanged) {
      try { await api.reorderGroups(gs.map(g => g.id)); }
      catch (e) { log.push('Xəta: qovluq sırası saxlanmadı. ' + e.message); }
    }
    if (needsReload) await load();
    // open the folders that just got something, so the result is visible
    if (touched.size || madeNew.length) {
      const open = new Set();
      [...touched].forEach(id => ancestorGroupIds(id, gs).forEach(x => open.add(x)));
      madeNew.forEach(id => { const g = gs.find(x => x.id === id); if (g?.parentId != null) ancestorGroupIds(g.parentId, gs).forEach(x => open.add(x)); });
      if (open.size) setExpanded(prev => { const o = { ...prev }; open.forEach(id => { o[id] = true; }); return o; });
    }
    if (openAfter != null) onOpen(openAfter); // the assistant stays open on the diagram
    return log;
  }

  const q = query.trim().toLowerCase();
  function matches(p) {
    if (!q) return true;
    return (p.title || '').toLowerCase().includes(q)
      || (p.subtitle || '').toLowerCase().includes(q)
      || String(p.id).includes(q);
  }

  const noResults = !loading && !error && groups.length === 0 && processes.length === 0;

  /* ---------- copy name / folder downloads ---------- */
  async function copyName(e, p) {
    e.stopPropagation();
    const text = p.title || '';
    try { await navigator.clipboard.writeText(text); }
    catch {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch { /* ignore */ }
      ta.remove();
    }
    setCopiedId(p.id);
    setTimeout(() => setCopiedId(c => (c === p.id ? null : c)), 1400);
  }
  // every diagram in a folder and its subfolders, with the subfolder name
  function deepItems(g) {
    const out = itemsOfGroup(g.id).map(p => ({ ...p }));
    for (const cg of childGroupsOf(g.id)) out.push(...deepItems(cg).map(p => ({ ...p, folder: p.folder || cg.name })));
    return out;
  }
  // Only this folder's (and its subfolders') rows of the İş axışları hesabatı
  async function exportGroupHesabat(g, format) {
    setGroupMenu(null);
    setHesabatBusy(g.id);
    try {
      const ids = new Set(collectDescendantGroupIds(g.id, groups).map(Number));
      const folders = groups.filter(x => ids.has(Number(x.id)));
      const diagrams = diagramsInScreenOrder().filter(p => ids.has(Number(p.groupId)));
      const data = loadScreenReport({ folders, diagrams, numberOf: screenNumber, t, tByText });   // 2.3.2: only what the cards show
      if (!data.rows.length) { alert(`"${g.name}" qovluğunda diaqram yoxdur.`); return; }
      if (format === 'word') await downloadGroupHesabatWord(g, data);
      else await downloadGroupHesabatExcel(g, data);
    } catch (e) {
      alert('Hesabat yüklənmədi: ' + (e.message || e));
    } finally {
      setHesabatBusy(null);
    }
  }

  useEffect(() => {
    if (groupMenu == null) return;
    const close = (e) => { if (!e.target.closest?.('.gm-wrap')) setGroupMenu(null); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [groupMenu]);

  /* ---------- recursive group render ---------- */
  function renderGroup(g, depth) {
    const fullItems = itemsOfGroup(g.id);
    const items = fullItems.filter(matches);
    const children = childGroupsOf(g.id);
    // count includes subfolders, so a folder whose files sit in a subfolder doesn't show 0
    const deepIds = new Set(collectDescendantGroupIds(g.id, groups).map(Number));
    const total = processes.filter(p => deepIds.has(Number(p.groupId))).length;
    const directCount = fullItems.length;

    if (q && !groupHasMatchDeep(g)) return null;
    if (isViewer && !groupHasAnyItemsDeep(g)) return null;

    const isOpen = q ? true : !!expanded[g.id];
    const dndOn = !isViewer && !q;
    const folderNo = groupNumber(g);
    const isGroupOver = groupOver === g.id && groupDrag.current !== g.id;
    const draggingG = draggingGroupId != null ? groups.find(x => x.id === draggingGroupId) : null;
    // a folder dropped into another, or a diagram from another folder: "goes inside" look
    const isNestTarget = isGroupOver && ((draggingG && normPid(draggingG) !== normPid(g)) || (itemDrag.current && Number(itemDrag.current.gid) !== Number(g.id)));

    return (
      <div
        key={g.id}
        className={`group-card ${mq.isSel(`g:${g.id}`) ? 'is-selected' : ''} ${isOpen ? 'open' : ''} ${isNestTarget ? 'drag-nest' : (isGroupOver ? `drag-over ${groupDropSide(g.id)}` : '')} ${depth > 0 ? 'nested' : ''}`}
        style={depth > 0 ? { marginLeft: 0, borderRadius: '12px' } : undefined}
        title={isNestTarget
          ? (draggingG ? `"${draggingG.name}" bura köçürüləcək` : 'Diaqram bu qovluğa köçürüləcək')
          : undefined}
      >
        <div
          data-sel={`g:${g.id}`}
          className="group-head"
          onClick={() => { if (!selecting()) toggleGroup(g.id); }}
          draggable={dndOn && armed === `g:${g.id}`}
          onDragStart={e => onGroupDragStart(e, g.id)}
          onDragOver={e => onGroupDragOver(e, g.id)}
          onDrop={e => onGroupDrop(e, g.id)}
          onDragEnd={onGroupDragEnd}
        >
          {dndOn && (
            <span className="order-grip group-grip" title="Sürüklə" onClick={e => e.stopPropagation()} onMouseDown={() => setArmed(`g:${g.id}`)}>
              <GripVertical size={15} />
            </span>
          )}
          <span className={`folder-no ${inTestFolder(g, groups) ? 'test' : ''}`}>{folderNo}</span>
          <span className="group-chevron">
            <ChevronRight size={18} />
          </span>
          <span className="group-folder">
            {isOpen ? <FolderOpen size={18} /> : <Folder size={18} />}
          </span>
          <span className="group-name">{g.name}{g.devOnly && <span className="test-tag" title="Yalnız developer görür">Test</span>}</span>
          <span className="group-count" title={total !== directCount ? `${directCount} bu qovluqda, ${total - directCount} alt qovluqlarda` : undefined}>{total}</span>

          {/* 2.2: on a phone the folder's buttons wait behind ⋮ (mobile.css) */}
          {!isViewer && (<button type="button" className="group-more-m" aria-label="Qovluğun düymələri"
            onClick={e => { e.stopPropagation(); e.currentTarget.closest('.group-head')?.classList.toggle('acts-open'); }}>
            <MoreVertical size={16} />
          </button>)}
          {!isViewer && (
            <span className="group-actions" onClick={e => e.stopPropagation()}>
              {/* download (PDF / JSON / report): first of the four buttons, one group, 4 px apart */}
              <span className="gm-wrap">
                <button className="group-act-btn" title="Yüklə" disabled={hesabatBusy === g.id}
                  onClick={() => setGroupMenu(m => (m === g.id ? null : g.id))}>
                  {hesabatBusy === g.id ? <Loader2 size={16} className="spin" /> : <FileDown size={16} />}
                </button>
                {groupMenu === g.id && (
                  <div className="gm-menu">
                    <button onClick={() => { setGroupMenu(null); setExportFor({ group: g, format: 'pdf' }); }}>
                      <FileText size={16} /><span>PDF olaraq yüklə<small>Albom və ya kitab · seçərək</small></span>
                    </button>
                    <button onClick={() => { setGroupMenu(null); setExportFor({ group: g, format: 'json' }); }}>
                      <FileJson size={16} /><span>JSON məlumat olaraq yüklə<small>Diaqramların datası · seçərək</small></span>
                    </button>
                    <button onClick={() => { setGroupMenu(null); setExportFor({ group: g, format: 'visio' }); }}>
                      <Shapes size={16} /><span>Visio olaraq yüklə<small>Hər diaqram ayrı səhifədə · seçərək</small></span>
                    </button>
                    {canHesabat('diagrams') && (
                      <>
                        <i className="gm-sep" />
                        <button onClick={() => exportGroupHesabat(g, 'excel')}>
                          <FileSpreadsheet size={16} /><span>Hesabatı Excel olaraq yüklə<small>Bu qovluğun diaqramları, ekrandakı kimi</small></span>
                        </button>
                        <button onClick={() => exportGroupHesabat(g, 'word')}>
                          <WordIcon /><span>Hesabatı Word olaraq yüklə<small>Bu qovluğun diaqramları, ekrandakı kimi</small></span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </span>
              {/* one "add" button: a small menu picks a diagram or a folder inside this one */}
              <span className="gm-wrap">
                <button className={`group-act-btn ${groupMenu === `add:${g.id}` ? 'on' : ''}`} title="Əlavə et"
                  disabled={saving}
                  onClick={() => setGroupMenu(m => (m === `add:${g.id}` ? null : `add:${g.id}`))}>
                  <CirclePlus size={16} />
                </button>
                {groupMenu === `add:${g.id}` && (
                  <div className="gm-menu gm-add">
                    <button onClick={async () => {
                      setGroupMenu(null);
                      const gid = await ensureGroupSaved(g.id);
                      if (gid == null) return;
                      setModal({ type: 'diagram-create', groupId: gid });
                    }}>
                      <Plus size={16} /><span>Diaqram<small>Bu qovluğa yeni diaqram</small></span>
                    </button>
                    <button onClick={() => { setGroupMenu(null); setModal({ type: 'group-create', parentId: g.id }); }}>
                      <FolderPlus size={16} /><span>Qovluq<small>Bu qovluğun içində alt qovluq</small></span>
                    </button>
                  </div>
                )}
              </span>
              <button className="group-act-btn" title="Adı dəyiş"
                onClick={() => setModal({ type: 'group-rename', group: g })}>
                <PenLine size={16} />
              </button>
              <button className="group-act-btn danger" title="Qovluğu götür (diaqramlar arxivə)"
                onClick={() => deleteGroup(g)}>
                <ArchiveDownIcon size={16} />
              </button>
            </span>
          )}
        </div>

        <Collapse open={isOpen} sound={!q}>
          <div className="group-body">
            {children.length === 0 && items.length === 0 && (
              <div className="child-empty">Bu qrupda diaqram yoxdur.</div>
            )}

            {children.map(cg => renderGroup(cg, depth + 1))}

            {items.map((p) => {
              const itemNo = fullItems.indexOf(p) + 1;
              const isItemOver = itemOver && itemOver.id === p.id
                && (!itemDrag.current || itemDrag.current.id !== p.id);
              return (
                <div
                  key={p.id}
                  ref={el => { if (el) itemRefs.current[p.id] = el; }}
                  data-sel={`p:${p.id}`}
                  className={`process-item diagram-row ${mq.isSel(`p:${p.id}`) ? 'is-selected' : ''} ${isItemOver ? `drag-over ${itemDropSide(g.id, p.id)}` : ''} ${highlightId === p.id ? 'just-opened' : ''}`}
                  onClick={() => { if (!selecting()) onOpen(p.id); }}
                  draggable={dndOn && armed === `p:${p.id}`}
                  onDragStart={e => onItemDragStart(e, g.id, p.id)}
                  onDragOver={e => onItemDragOver(e, g.id, p.id)}
                  onDrop={e => onItemDrop(e, g.id, p.id)}
                  onDragEnd={onItemDragEnd}
                >
                  {dndOn && (
                    <span className="order-grip item-grip" title="Sürüklə" onClick={e => e.stopPropagation()} onMouseDown={() => setArmed(`p:${p.id}`)}>
                      <GripVertical size={14} />
                    </span>
                  )}
                  <div className="num">{folderNo}.{itemNo}</div>
                  <div className="label">
                    <span className="row-title">
                      {(() => { const t = String(p.title || ''); const i = t.lastIndexOf(' '); return i > 0 ? t.slice(0, i + 1) : ''; })()}
                      <span className="title-tail">
                      {(() => { const t = String(p.title || ''); const i = t.lastIndexOf(' '); return i > 0 ? t.slice(i + 1) : t; })()}
                      <button
                        draggable={false}
                        onMouseDown={(e) => e.stopPropagation()}
                        type="button"
                        className={`copy-name ${copiedId === p.id ? 'done' : ''}`}
                        title={copiedId === p.id ? 'Kopyalandı' : 'Adı kopyala'}
                        onClick={(e) => copyName(e, p)}
                      >
                        {copiedId === p.id ? <Check size={13} /> : <Copy size={13} />}
                      </button>
                      </span>
                    </span>
                    {p.subtitle ? <span className="row-subtitle">{p.subtitle}</span> : null}
                  </div>
                  <div className="row-status" onClick={e => e.stopPropagation()}>
                    <StatusControl value={p.status} editable={isAdmin} onChange={(s) => changeStatus(p, s)} />
                  </div>
                  {!isViewer && (
                    <div className="row-actions" onClick={e => e.stopPropagation()}>
                      {/* 2.2.28 (design B): the buttons stay; the question opens under the archive button */}
                      <button className="action-btn" title="Redaktə et"
                        onClick={() => setModal({ type: 'diagram-edit', proc: p })}>
                        <Edit3 size={16} />
                      </button>
                      <span className="ac-anchor">
                        <button className={`action-btn ${pendingArchive === p.id ? 'ac-on' : ''}`} title="Arxivə köçür"
                          onClick={(e) => (pendingArchive === p.id ? cancelArchive(e) : requestArchive(e, p))}>
                          <Archive size={16} />
                        </button>
                        {pendingArchive === p.id && <ArchiveConfirm onYes={(e) => confirmArchive(e, p)} onNo={cancelArchive} />}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Collapse>
      </div>
    );
  }

  return (
    <>
      <HubBar
        current='diagrams'
        onBack={onBack}
        onSwitch={onSwitchHub}
        time={fmtTime(now)}
        date={fmtDate(now)}
        query={query}
        setQuery={setQuery}
        searchRef={searchInputRef}
        aiOpen={aiOpen}
        setAiOpen={setAiOpen}
        showCollapse={groups.length > 0}
        allOpen={allOpen}
        onToggleCollapse={toggleCollapseAll}
        onReport={(!isViewer || canHesabat('diagrams')) && onOpenSheets ? onOpenSheets : undefined}
        onNew={!isViewer ? () => setModal({ type: 'group-create', parentId: null }) : undefined}
      />
      {saveError && (
        <div className="empty-state error" style={{ margin: '8px 24px 0' }}>
          Yadda saxlanmadı: {saveError}
        </div>
      )}
      <br />
      {isAdmin && <MarqueeLayer m={mq} itemWord={'diaqram'} busy={mqBusy} onArchive={archiveSelected} onDelete={deleteSelected} onExcel={canHesabat('diagrams') ? exportSelectedHesabat : undefined} />}
      <div className="home-wrap">
        <LogoFull size="large" />
        <h2 className="home-title">
          {(settings?.org_title) || 'ABŞERON LOGİSTİKA MƏRKƏZİ'}<br />
          {(settings?.diagrams_page_title) || 'İş Axışları'}
          {isAdmin && settings && (
            <TitleEditButton
              heading="Başlığı dəyiş"
              nameLabel="Səhifə başlığı"
              name0={(settings?.diagrams_page_title) || 'İş Axışları'}
              onSave={({ name }) => saveSettings({ diagrams_page_title: name })}
            />
          )}
        </h2>

        <div className="process-list">
          {loading && <div className="empty-state"><Loader2 size="page" label="Yüklənir..." /></div>}
          {error && !loading && <div className="empty-state error">{error}</div>}
          {noResults && <div className="empty-state">Heç bir qrup yoxdur</div>}
        {(!isViewer || canHesabat('diagrams')) && !loading && onOpenSheets && (
            <button className="process-item create-btn sheets-open-btn" onClick={onOpenSheets} disabled={busy}>
              <div className="num"><FileSpreadsheet size={20} /></div>
              <div className="label">{t('home.open_sheets', 'İş axışların hesabatı')}</div>
            </button>
          )}
        {!isViewer && !loading && (
            <button className="process-item create-btn" onClick={() => setModal({ type: 'group-create', parentId: null })} disabled={busy}>
              <div className="num"><FolderPlus size={20} /></div>
              <div className="label">{t('home.new_group', 'Yeni qrup yarat')}</div>
            </button>
          )}

          {!isViewer && draggingGroupId != null && normPid(groups.find(g => g.id === draggingGroupId) || {}) !== null && (
            <div
              className={`root-drop-zone ${groupOver === '__root__' ? 'drag-over' : ''}`}
              onDragOver={onRootDragOver}
              onDrop={onRootDrop}
            >
              Bura burax — kök səviyyəyə (əsas siyahıya) köçür
            </div>
          )}

          {!loading && !error && childGroupsOf(null).flatMap((g, i, arr) => [
            g.devOnly && !arr[i - 1]?.devOnly ? <div key="test-sep" className="test-sep">Test qovluqları</div> : null,
            renderGroup(g, 0)
          ])}

          {!isViewer && !loading && !error && archived.length > 0 && (() => {
            const items = archived.filter(Boolean).filter(matches);
            if (q && items.length === 0) return null;
            return (
              <ArchiveSection
                items={items}
                total={archived.length}
                open={q ? true : archiveOpen}
                onToggle={() => setArchiveOpen(v => !v)}
                statusMeta={PROCESS_STATUS_META}
                onOpen={(p) => onOpen(p.id)}
                onRestore={unarchiveProcess}
                onDelete={deleteArchived}
              />
            );
          })()}
        </div>
      </div>

      {isAdmin && (
        <AiBinding
          context={aiContext}
          runActions={runAiActions}
          suggestions={[
            'SSO mövzusunda proses diaqramı yarat',
            'Yeni qovluq yarat: Təhlükəsizlik prosesləri',
            'Gömrüklə bağlı diaqramları tap',
            'PDF proses xəritəsini yükləyib ondan diaqram yaratmaq istəyirəm',
            'Nə edə bilərsən?'
          ]}
        />
      )}

      {modal?.type === 'group-create' && (
        <NameModal heading={modal.parentId ? 'Yeni alt qrup' : 'Yeni qrup'} nameLabel="Qrup adı" namePlaceholder="Qrupun adı"
          saveLabel="Yarat" sheetOptions={sheetOptions} sheetPickAs="group" groups={groups}
          withTestSwitch={meIsDev() && !modal.parentId}
          onClose={() => setModal(null)} onSave={saveGroupCreate} />
      )}
      {modal?.type === 'group-rename' && (
        <NameModal heading="Qrupu adlandır" nameLabel="Qrup adı" name0={modal.group.name}
          onClose={() => setModal(null)} onSave={saveGroupRename} />
      )}
      {modal?.type === 'diagram-create' && (
        <NameModal heading="Yeni diaqram" nameLabel="İş axışının adı" withSubtitle
          withGroup groups={groups.filter(g => !isTempId(g.id))} groupId0={modal.groupId}
          namePlaceholder="Əsas ad" subtitlePlaceholder="Qısa İş axışının nömrəsi (məcburi deyil)"
          saveLabel="Yarat və aç"
          sheetOptions={sheetOptions}
          withImport onImport={importDiagramExcel} onImportJson={importDiagramJson} onTemplate={downloadTemplate}
          onClose={() => setModal(null)} onSave={saveDiagramCreate} />
      )}
      {exportFor && (
        <GroupExportDialog
          group={exportFor.group}
          items={deepItems(exportFor.group)}
          initialFormat={exportFor.format}
          onClose={() => setExportFor(null)}
        />
      )}
      {restoreItem && (
        <RestoreDialog
          item={restoreItem}
          groups={groups}
          onConfirm={confirmRestore}
          onClose={() => setRestoreItem(null)}
        />
      )}
      {modal?.type === 'diagram-edit' && (
        <NameModal heading="Diaqramı redaktə et" nameLabel="İş axışının adı" withSubtitle
          withGroup groups={groups.filter(g => !isTempId(g.id))} groupId0={modal.proc.groupId}
          name0={modal.proc.title || ''} subtitle0={modal.proc.subtitle || ''}
          onClose={() => setModal(null)} onSave={saveDiagramEdit} />
      )}
    </>
  );
}
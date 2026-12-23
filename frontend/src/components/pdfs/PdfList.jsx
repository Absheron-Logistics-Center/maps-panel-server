import { MoreVertical } from 'lucide-react';
import FileButton from '../fileButton/FileButton.jsx';
import { useState, useEffect, useRef } from 'react';
import { LogoFull } from '../Logo.jsx';
import HubBar from '../hubBar/HubBar.jsx';
import { useAi } from '../ai/AiHost.jsx';
import {
  ChevronLeft, ChevronRight, ChevronDown, ChevronsDownUp, ChevronsUpDown,
  Plus, Loader2, Trash2,
  Eye, Edit3, Search, Folder, FolderOpen, FolderPlus, GripVertical,
  Save, Upload
} from '../icons.jsx';
import { Archive, ArchiveRestore, FileSpreadsheet, FileUp, CirclePlus, PenLine } from 'lucide-react';
import ArchiveDownIcon from '../ArchiveDownIcon.jsx';
import { api, setToken, logActivityLogout } from '../../api/client.js';
import { pdfsApi } from '../../api/pdfsClient.js';
import { StatusControl, DOC_STATUS_META as DOC_META_DEFAULT, DOC_STATUS_ORDER as DOC_ORDER_DEFAULT } from '../Status.jsx';
import PdfFormModal from './PdfFormModal.jsx';
import NameModal from '../NameModal.jsx';
import TitleEditButton from '../TitleEditButton.jsx';
import { useLabels } from '../../labels/LabelsContext.jsx';
import RestoreDialog from '../RestoreDialog.jsx';
import FileTypePill from '../FileTypePill.jsx';
import FileNameEdit from '../FileNameEdit.jsx';
import ArchiveSection from '../ArchiveSection.jsx';
import Collapse from '../../feel/Collapse.jsx';
import { canHesabat } from '../../access.js';
import { leave, expectArrival } from '../../lib/motion.js';
import { useMarquee, MarqueeLayer } from '../MarqueeSelect.jsx';
import { liftDrag } from '../../dnd/dragLift.js';
import { orderRoots, rootNumber, inTestFolder, meIsDev } from '../devTest/devTest.js';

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
function fmtSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function DownloadIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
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

export default function PdfList({
  onBack,
  onLogout,
  onSwitchHub,
  onOpenSheets,
  apiClient = pdfsApi,
  pageTitleKey = 'pdf_page_title',
  pageTitleDefault = 'Normativ Sənədlər',
  withStatus = true,
  sheetsKind = 'pdfs',
  focusItemId = null,
  statusMeta = DOC_META_DEFAULT,
  statusOrder = DOC_ORDER_DEFAULT,
  sheetsLabel = null,
}) {
  const DOC_STATUS_META = statusMeta;
  const DOC_STATUS_ORDER = statusOrder;
  const { t, tByText, rawByText, LabelPen } = useLabels();
  const [now, setNow] = useState(new Date());
  const [groups, setGroups] = useState([]);
  const [pdfs, setPdfs] = useState([]);
  const [archived, setArchived] = useState([]);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [query, setQuery] = useState('');
  const { open: aiOpen, setOpen: setAiOpen } = useAi();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(null);
  const [expanded, setExpanded] = useState({});
  const [modal, setModal] = useState(null); // pdf modal: {mode, pdf?, defaultGroupId?}
  const [gmodal, setGmodal] = useState(null); // group modal: {type:'create'|'rename', group?, parentId?}
  const [settings, setSettings] = useState(null);
  const [pendingArchive, setPendingArchive] = useState(null); // pdf id awaiting confirm
  const [sheetOptions, setSheetOptions] = useState([]);
  const searchInputRef = useRef(null);
  // ---- restoring position when opened from a Sheets row ----
  const itemRefs = useRef({});          // pdfId -> row DOM node
  const [highlightId, setHighlightId] = useState(null);
  const restoredForRef = useRef(null);  // last focusItemId we already handled

  // ---- staged (unsaved) folder edits ----
  // Folder create/rename/move/delete/reorder are applied to local state only.
  // pristineGroupsRef holds the last-saved-from-server snapshot so "Save All"
  // can diff against it and send only what actually changed.
  const pristineGroupsRef = useRef([]);
  const pristinePdfsRef = useRef([]);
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
  }, [dirty, groups, pdfs]);

  // ---- drag & drop ordering ----
  const groupDrag = useRef(null);
  const [groupOver, setGroupOver] = useState(null);
  const [draggingGroupId, setDraggingGroupId] = useState(null);
  const [addMenu, setAddMenu] = useState(null);   // folder whose "+" menu is open
  useEffect(() => {
    if (addMenu == null) return undefined;
    const close = (e) => { if (!e.target.closest?.('.gm-wrap')) setAddMenu(null); };
    const key = (e) => { if (e.key === 'Escape') setAddMenu(null); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', key); };
  }, [addMenu]);
  const itemDrag = useRef(null);
  const [itemOver, setItemOver] = useState(null);

  const role = localStorage.getItem('role');
  const isAdmin = role === 'admin' || role === 'editor_2';
  const mqWord = sheetsKind === 'jobs' ? 'vəzifə təlimatı' : sheetsKind === 'templates' ? 'şablon' : 'sənəd';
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
    const folderItems = pdfs.filter(p => inFolders.has(Number(p.groupId)));
    const items = mq.itemIds().map(id => pdfs.find(p => p.id === id)).filter(p => p && !inFolders.has(Number(p.groupId)));
    return { roots, inFolders, folderItems, items };
  }
  function describe({ roots, folderItems, items }) {
    return [items.length ? `${items.length} ${mqWord}` : '', roots.length ? `${roots.length} qovluq (içində ${folderItems.length} ${mqWord})` : ''].filter(Boolean).join(' və ');
  }
  function dropFolders(roots, inFolders) {
    if (!roots.length) return;
    setGroups(prev => prev.filter(x => !inFolders.has(x.id)));
    setPdfs(prev => prev.filter(p => !inFolders.has(Number(p.groupId))));
    setDirty(true); // saved by auto-save; the backend archives what was inside
  }
  async function archiveSelected() {
    const sc = selectionScope();
    if (!sc.items.length && !sc.roots.length) return;
    if (!confirm(`${describe(sc)} arxivə köçürülsün?\nOradan bərpa etmək olar.`)) return;
    setMqBusy(true);
    const moves = [...sc.roots.map(g => `[data-sel="g:${g.id}"]`), ...sc.items.map(p => `[data-sel="p:${p.id}"]`)]
      .map((sel, i) => leave(sel, 'fall', { delay: i * 70 }));
    [...sc.items, ...sc.folderItems].forEach((p, i) => expectArrival(`[data-arch="${p.id}"]`, 'drop', { delay: Math.min(i, 8) * 110 }));
    try {
      for (const p of sc.items) await apiClient.archive(p.id);
      await Promise.all(moves.map(m => m.done));
      const gone = new Set(sc.items.map(p => p.id));
      setPdfs(prev => prev.filter(p => !gone.has(p.id)));
      dropFolders(sc.roots, sc.inFolders);
      mq.clear();
      if (!sc.roots.length) await load();
    } catch (err) { moves.forEach(m => m.undo()); alert('Arxivə köçürülə bilmədi: ' + err.message); load(); }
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
      for (const p of all) { await apiClient.remove(p.id); }
      await Promise.all(moves.map(m => m.done));
      const gone = new Set(all.map(p => p.id));
      setPdfs(prev => prev.filter(p => !gone.has(p.id)));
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
  // 1.9.25: Gemini's file actions and quick commands changed this list: read it again (not over unsaved edits)
  const dirtyRef = useRef(false);
  dirtyRef.current = dirty;
  useEffect(() => {
    const again = () => { if (!dirtyRef.current) load(); };
    window.addEventListener('mp-files-changed', again);
    return () => window.removeEventListener('mp-files-changed', again);
  }, []);
  useEffect(() => { api.getSettings().then(setSettings).catch(() => setSettings({})); }, []);

  // Restore position for the item opened from a Sheets row: open its
  // folder chain, scroll it into view, and highlight it for a couple
  // seconds so it's easy to spot again.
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
        const p = pdfs.find(x => String(x.id) === s.id); if (!p) return '';
        return [...chainOf(p.groupId).reverse().map(g => g.name), p.title || p.name || ""].filter(Boolean).join(' › ');
      },
      reveal(sel) {
        const s = parse(sel); if (!s) return false;
        const gid = s.k === 'g' ? normPid(groups.find(x => String(x.id) === s.id) || {}) : pdfs.find(x => String(x.id) === s.id)?.groupId;
        const chain = gid != null ? chainOf(gid) : [];
        if (chain.length) setExpanded(prev => { const o = { ...prev }; chain.forEach(g => { o[g.id] = true; }); return o; });
        return true;
      }
    };
    return () => { delete window.__mpSel; };
  }, [pdfs, groups]);
  useEffect(() => {
    if (loading || focusItemId == null) return;
    if (restoredForRef.current === focusItemId) return;
    const item = pdfs.find(p => String(p.id) === String(focusItemId));
    if (!item) return;
    restoredForRef.current = focusItemId;

    const chain = ancestorGroupIds(item.groupId, groups);
    if (chain.length) {
      setExpanded(prev => {
        const o = { ...prev };
        chain.forEach(id => { o[id] = true; });
        return o;
      });
    }
    setHighlightId(item.id);
    const raf = requestAnimationFrame(() => {
      itemRefs.current[item.id]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
    const timer = setTimeout(() => setHighlightId(null), 2000);
    return () => { cancelAnimationFrame(raf); clearTimeout(timer); };
  }, [loading, focusItemId, pdfs, groups]);

  async function saveSettings(patch) {
    const next = await api.updateSettings(patch);
    setSettings(next);
  }

  async function load() {
    setLoading(true);
    setError('');
    try {
      const data = await apiClient.list();
      const gs = data.groups || [];
      const list = data.pdfs || []; // keep stored order (drag & drop reordering)
      setGroups(gs);
      setPdfs(list);
      setArchived((data.archived || []).filter(Boolean));
      // all groups start CLOSED the first time we see them
      setExpanded(prev => {
        const o = { ...prev };
        gs.forEach(g => { if (!(g.id in o)) o[g.id] = false; });
        return o;
      });
      pristineGroupsRef.current = gs.map(g => ({ id: g.id, name: g.name, parentId: normPid(g) }));
      pristinePdfsRef.current = list;
      setDirty(false);
      setSaveError('');
      try {
        const sheets = await api.listSheets(sheetsKind);
        setSheetOptions(sheets?.items || []);
      } catch {
        setSheetOptions([]);
      }
    } catch (e) {
      setError(e.message);
      if (e.status === 401) onLogout();
    } finally {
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
  function toggleGroup(gid) { setExpanded(prev => ({ ...prev, [gid]: !prev[gid] })); }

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
  // Cancelled (Ləğv edildi) items are hidden from this list entirely — they
  // stay reachable/editable only from the Sheets page.
  function itemsOfGroup(gid) {
    return pdfs.filter(p => Number(p.groupId) === Number(gid) && p.status !== 'cancelled');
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
    const ids = pdfs.filter(p => Number(p.groupId) === Number(gid)).map(p => p.id);
    return ids.indexOf(d.id) < ids.indexOf(id) ? 'drop-after' : 'drop-before';
  }
  function onGroupDragStart(e, gid) {
    if (!isAdmin) return;
    groupDrag.current = gid;
    setDraggingGroupId(gid);
    e.dataTransfer.effectAllowed = 'move';
    liftDrag(e, e.currentTarget);
  }
  function onGroupDragOver(e, gid) {
    if (groupDrag.current == null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (groupOver !== gid) setGroupOver(gid);
  }
  function onGroupDrop(e, gid) {
    e.preventDefault();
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
    // PDFs) stays linked to it by id, so it all moves along together.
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

  /* ---------- drag & drop: PDFs inside a folder ---------- */
  function onItemDragStart(e, gid, id) {
    if (!isAdmin) return;
    e.stopPropagation();
    itemDrag.current = { gid, id };
    e.dataTransfer.effectAllowed = 'move';
    liftDrag(e, e.currentTarget);
  }
  function onItemDragOver(e, gid, id) {
    const d = itemDrag.current;
    if (!d || Number(d.gid) !== Number(gid)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    if (!itemOver || itemOver.id !== id) setItemOver({ gid, id });
  }
  async function onItemDrop(e, gid, id) {
    const d = itemDrag.current;
    itemDrag.current = null;
    setItemOver(null);
    if (!d || Number(d.gid) !== Number(gid) || d.id === id) return;
    e.preventDefault();
    e.stopPropagation();
    const groupIds = pdfs.filter(p => Number(p.groupId) === Number(gid)).map(p => p.id);
    const fi = groupIds.indexOf(d.id), ti = groupIds.indexOf(id);
    if (fi < 0 || ti < 0) return;
    groupIds.splice(ti, 0, groupIds.splice(fi, 1)[0]);
    const byId = new Map(pdfs.map(p => [p.id, p]));
    let k = 0;
    const reordered = pdfs.map(p => {
      if (Number(p.groupId) !== Number(gid)) return p;
      return byId.get(groupIds[k++]) || p;
    }).filter(Boolean);
    setPdfs(reordered);
    try { await apiClient.reorderPdfs(Number(gid), groupIds); } catch { load(); }
  }
  function onItemDragEnd() { itemDrag.current = null; setItemOver(null); }

  async function viewPdf(p) {
    setBusy(p.id);
    try { await apiClient.view(p.id); }
    catch (e) { alert('Xəta: ' + e.message); }
    finally { setBusy(null); }
  }
  async function downloadPdf(p) {
    setBusy(p.id);
    try { await apiClient.download(p.id, p.filename); }
    catch (e) { alert('Xəta: ' + e.message); }
    finally { setBusy(null); }
  }
  async function removePdf(e, p) {
    e.stopPropagation();
    if (!confirm(`"${p.title}" PDF-i silmək istəyirsiniz?`)) return;
    try {
      await apiClient.remove(p.id);
      setPdfs(prev => prev.filter(x => x.id !== p.id));
    } catch (err) { alert('Silinə bilmədi: ' + err.message); }
  }

  async function changeStatus(p, s) {
    setPdfs(prev => prev.map(x => x.id === p.id ? { ...x, status: s } : x));
    try { await apiClient.setStatus(p.id, s); }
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
      await apiClient.archive(p.id);
      await move.done;
      setPendingArchive(null);
      expectArrival(`[data-arch="${p.id}"]`, 'drop');
      await load();
      setArchiveOpen(true);
    } catch (err) { move.undo(); alert('Arxivə köçürülə bilmədi: ' + err.message); }
  }
  async function confirmRestorePdf(target) {
    const p = restoreItem;
    setRestoreItem(null);                       // the window goes, so the row can be seen rising
    const move = leave(`[data-arch="${p.id}"]`, 'float');
    try { await apiClient.unarchive(p.id, target); }
    catch (err) { move.undo(); alert('Bərpa olunmadı: ' + err.message); return; }
    await move.done;
    expectArrival(`[data-sel="p:${p.id}"]`, 'rise');
    await load();
  }
  const [restoreItem, setRestoreItem] = useState(null);
  // "Faylı dəyiş": pick a new file -> replaces the item's file (title, folder, status stay)
  const replaceInputRef = useRef(null);
  const replaceTargetRef = useRef(null);
  async function onReplacePicked(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    const p = replaceTargetRef.current;
    if (!file || !p) return;
    if (!/\.(pdf|docx?|xlsx?)$/i.test(file.name)) { alert('Yalnız PDF, Word və ya Excel faylı yükləmək olar.'); return; }
    if (!confirm(`"${p.title}" — köhnə fayl (${p.filename}) yeni faylla əvəz olunsun?\nYeni fayl: ${file.name}`)) return;
    setBusy(p.id);
    try { await apiClient.update(p.id, { file }); await load(); }
    catch (err) { alert('Fayl dəyişdirilmədi: ' + err.message); }
    finally { setBusy(null); }
  }
  function unarchivePdf(e, p) {
    e.stopPropagation();
    setRestoreItem(p); // asks which folder (or a new one) first
  }
  async function deleteArchivedPdf(e, p) {
    e.stopPropagation();
    if (!confirm(`"${p.title}" arxivdən silinsin?`)) return;
    const move = leave(`[data-arch="${p.id}"]`, 'trash');
    try {
      await apiClient.remove(p.id);
      await move.done;
      setArchived(prev => prev.filter(x => x.id !== p.id));
    } catch (err) { move.undo(); alert('Silinə bilmədi: ' + err.message); }
  }

  async function handleModalSave(payload) {
    try {
      if (modal?.mode === 'create') await apiClient.create(payload);
      else if (modal?.mode === 'edit') await apiClient.update(modal.pdf.id, payload);
      setModal(null);
      await load();
    } catch (e) { alert('Xəta: ' + e.message); }
  }

  /* ---------- group actions (staged locally, sent on Save All) ---------- */
  function saveGroupCreate({ name, devOnly }) {
    const parentId = gmodal?.parentId ?? null;
    const tempId = nextTempId();
    setGroups(prev => [...prev, { id: tempId, name, parentId: parentId || null, ...(devOnly && !parentId ? { devOnly: true } : {}) }]);
    setExpanded(prev => ({ ...prev, [tempId]: true }));
    setGmodal(null);
    setDirty(true);
  }
  function saveGroupRename({ name }) {
    const gid = gmodal.group.id;
    setGroups(prev => prev.map(g => g.id === gid ? { ...g, name } : g));
    setGmodal(null);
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
        + (count ? ` İçindəki ${count} sənəd ARXİVƏ köçürüləcək (fayllar saxlanılır, oradan bərpa etmək olar).` : '');
    }
    if (!confirm(msg)) return;
    const allIds = collectDescendantGroupIds(g.id, groups);
    pdfs.filter(p => allIds.includes(Number(p.groupId)))
      .forEach((p, i) => expectArrival(`[data-arch="${p.id}"]`, 'drop', { delay: Math.min(i, 8) * 110, within: 20000 }));
    await leave(`[data-sel="g:${g.id}"]`, 'fall').done;
    setGroups(prev => prev.filter(x => !allIds.includes(x.id)));
    setPdfs(prev => prev.filter(p => !allIds.includes(Number(p.groupId))));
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
        const created = await apiClient.createGroup(g.name, parentId, g.devOnly === true);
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
        await apiClient.renameGroup(g.id, g.name);
      }
      const newParentId = g.parentId == null ? null : resolve(g.parentId);
      if (before.parentId !== newParentId) {
        await apiClient.moveGroup(g.id, newParentId);
      }
    }

    // 3) deleted groups — only call delete on the topmost deleted group in
    //    each removed subtree (backend cascades to subgroups + PDFs).
    const currentIds = new Set(groups.filter(g => !isTempId(g.id)).map(g => g.id));
    const deletedIds = pristineGroupsRef.current.filter(g => !currentIds.has(g.id)).map(g => g.id);
    const deletedSet = new Set(deletedIds);
    const deletedRoots = deletedIds.filter(id => {
      const g = pristineById.get(id);
      return !g.parentId || !deletedSet.has(g.parentId);
    });
    for (const gid of deletedRoots) {
      await apiClient.deleteGroup(gid);
    }

    // 4) final sibling order — send the fully-resolved current order so
    //    display order matches exactly what was arranged locally.
    const finalOrder = groups.filter(g => !isTempId(g.id) || idMap.has(g.id)).map(g => resolve(g.id));
    await apiClient.reorderGroups(finalOrder);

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
    setPdfs(pristinePdfsRef.current.map(p => ({ ...p })));
    setExpanded(prev => {
      const o = { ...prev };
      pristineGroupsRef.current.forEach(g => { if (!(g.id in o)) o[g.id] = false; });
      return o;
    });
    setDirty(false);
    setSaveError('');
  }

  // A brand-new (unsaved) folder only exists locally — the backend needs a
  // real id before a PDF can be uploaded into it. Rather than leaving the
  // "add PDF" button disabled and confusing, silently save the pending
  // folder structure first, then continue with the real id.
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

  const q = query.trim().toLowerCase();
  function matches(p) {
    if (!q) return true;
    return (p.title || '').toLowerCase().includes(q)
      || (p.subtitle || '').toLowerCase().includes(q);
  }

  const noResults = !loading && !error && groups.length === 0 && pdfs.length === 0;

  /* ---------- recursive group render ---------- */
  function renderGroup(g, depth) {
    const fullItems = itemsOfGroup(g.id);
    const items = fullItems.filter(matches);
    const children = childGroupsOf(g.id);
    // count includes subfolders, so a folder whose files sit in a subfolder doesn't show 0
    const deepIds = new Set(collectDescendantGroupIds(g.id, groups).map(Number));
    const total = pdfs.filter(p => deepIds.has(Number(p.groupId))).length;
    const directCount = fullItems.length;

    if (q && !groupHasMatchDeep(g)) return null;
    if (!isAdmin && !groupHasAnyItemsDeep(g)) return null;

    const isOpen = q ? true : !!expanded[g.id];
    const dndOn = isAdmin && !q;
    const folderNo = groupNumber(g);
    const isGroupOver = groupOver === g.id && groupDrag.current !== g.id;
    const draggingG = draggingGroupId != null ? groups.find(x => x.id === draggingGroupId) : null;
    const isNestTarget = isGroupOver && draggingG && normPid(draggingG) !== normPid(g);

    return (
      <div
        key={g.id}
        className={`group-card ${mq.isSel(`g:${g.id}`) ? 'is-selected' : ''} ${isOpen ? 'open' : ''} ${isNestTarget ? 'drag-nest' : (isGroupOver ? `drag-over ${groupDropSide(g.id)}` : '')} ${depth > 0 ? 'nested' : ''}`}
        style={depth > 0 ? { marginLeft: 0, borderRadius: '12px' } : undefined}
        title={isNestTarget ? `"${draggingG.name}" bura köçürüləcək` : undefined}
      >
        <div
          data-sel={`g:${g.id}`}
          className="group-head"
          onClick={() => toggleGroup(g.id)}
          draggable={dndOn}
          onDragStart={e => onGroupDragStart(e, g.id)}
          onDragOver={e => onGroupDragOver(e, g.id)}
          onDrop={e => onGroupDrop(e, g.id)}
          onDragEnd={onGroupDragEnd}
        >
          {dndOn && (
            <span className="order-grip group-grip" title="Sürüklə" onClick={e => e.stopPropagation()}>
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
          {isAdmin && (<button type="button" className="group-more-m" aria-label="Qovluğun düymələri"
            onClick={e => { e.stopPropagation(); e.currentTarget.closest('.group-head')?.classList.toggle('acts-open'); }}>
            <MoreVertical size={16} />
          </button>)}
          {isAdmin && (
            <span className="group-actions" onClick={e => e.stopPropagation()}>
              {/* one "add" button: a small menu picks a PDF or a folder inside this one */}
              <span className="gm-wrap">
                <button className={`group-act-btn ${addMenu === g.id ? 'on' : ''}`} title="Əlavə et"
                  disabled={saving}
                  onClick={() => setAddMenu(m => (m === g.id ? null : g.id))}>
                  <CirclePlus size={16} />
                </button>
                {addMenu === g.id && (
                  <div className="gm-menu gm-add">
                    <button onClick={async () => {
                      setAddMenu(null);
                      const gid = await ensureGroupSaved(g.id);
                      if (gid == null) return;
                      setModal({ mode: 'create', defaultGroupId: gid });
                    }}>
                      <Plus size={16} /><span>PDF sənəd<small>Bu qovluğa yeni sənəd</small></span>
                    </button>
                    <button onClick={() => { setAddMenu(null); setGmodal({ type: 'create', parentId: g.id }); }}>
                      <FolderPlus size={16} /><span>Qovluq<small>Bu qovluğun içində alt qovluq</small></span>
                    </button>
                  </div>
                )}
              </span>
              <button className="group-act-btn" title="Adı dəyiş"
                onClick={() => setGmodal({ type: 'rename', group: g })}>
                <PenLine size={16} />
              </button>
              <button className="group-act-btn danger" title="Qovluğu götür (sənədlər arxivə)"
                onClick={() => deleteGroup(g)}>
                <ArchiveDownIcon size={16} />
              </button>
            </span>
          )}
        </div>

        <Collapse open={isOpen} sound={!q}>
          <div className="group-body">
            {children.length === 0 && items.length === 0 && (
              <div className="child-empty">Bu qrupda sənəd yoxdur.</div>
            )}

            {children.map(cg => renderGroup(cg, depth + 1))}

            {items.map((p) => {
              const itemNo = fullItems.indexOf(p) + 1;
              const isItemOver = itemOver && itemOver.id === p.id
                && (!itemDrag.current || itemDrag.current.id !== p.id);
              return (
                <div
                  key={p.id}
                  ref={(el) => { itemRefs.current[p.id] = el; }}
                  data-sel={`p:${p.id}`}
                  className={`process-item pdf-item ${mq.isSel(`p:${p.id}`) ? 'is-selected' : ''} ${isItemOver ? `drag-over ${itemDropSide(g.id, p.id)}` : ''} ${highlightId === p.id ? 'just-opened' : ''}`}
                  draggable={dndOn}
                  onDragStart={e => onItemDragStart(e, g.id, p.id)}
                  onDragOver={e => onItemDragOver(e, g.id, p.id)}
                  onDrop={e => onItemDrop(e, g.id, p.id)}
                  onDragEnd={onItemDragEnd}
                >
                  {dndOn && (
                    <span className="order-grip item-grip" title="Sürüklə" onClick={e => e.stopPropagation()}>
                      <GripVertical size={14} />
                    </span>
                  )}
                  <div className="num">{folderNo}.{itemNo}</div>
                  <div className="label">
                    <span className="row-title">{p.title}</span>
                    {p.subtitle ? <span className="row-subtitle">{p.subtitle}</span> : null}
                  </div>

                  {withStatus && (
                    <div className="row-status" onClick={e => e.stopPropagation()}>
                      <StatusControl
                        value={p.status}
                        editable={isAdmin}
                        onChange={(s) => changeStatus(p, s)}
                        meta={DOC_STATUS_META}
                        order={DOC_STATUS_ORDER}
                      />
                    </div>
                  )}

                  {(p.noFile || !p.filename) && (
                    isAdmin ? (
                      <button
                        type="button"
                        className="pdf-nofile-badge pdf-nofile-upload"
                        title="Fayl yükləmək üçün klikləyin"
                        onClick={(e) => { e.stopPropagation(); setModal({ mode: 'edit', pdf: p }); }}
                      >
                        <Upload size={12} />
                        <span>{tByText('Fayl yüklənməyib')}</span>
                      </button>
                    ) : (
                      <span className="pdf-nofile-badge" title="Sheets-dən avtomatik yaradılıb — fayl hələ yüklənməyib">
                        {tByText('Fayl yüklənməyib')}
                      </span>
                    )
                  )}

                  <div className="pdf-actions">
                    {/* 2.3 (design C, option 4): the file fills the row up to the buttons; a click opens it, the pencil renames it */}
                    {!p.noFile && p.filename && (
                      <FileButton
                        filename={p.filename}
                        size={p.size ? fmtSize(p.size) : ''}
                        editable={isAdmin}
                        hideName={sheetsKind === 'jobs'}
                        onOpen={() => viewPdf(p)}
                        onRename={async (name) => {
                          const it = await apiClient.update(p.id, { filename: name });
                          setPdfs(prev => prev.map(x => (x.id === p.id ? { ...x, filename: it?.filename || name } : x)));
                        }}
                      />
                    )}
                    <button className="action-btn" onClick={() => viewPdf(p)} disabled={busy === p.id || p.noFile || !p.filename} title={rawByText('Bax')}>
                      {busy === p.id ? <Loader2 size={15} className="spin" /> : <Eye size={15} />}
                      <span>{tByText('Bax')}</span>
                    </button>
                    <button className="action-btn" onClick={() => downloadPdf(p)} disabled={busy === p.id || p.noFile || !p.filename} title={rawByText('Yüklə')}>
                      <DownloadIcon size={15} /><span>{tByText('Yüklə')}</span>
                    </button>
                    {isAdmin && (
                      <>
                        {pendingArchive === p.id ? (
                          <div className="archive-confirm">
                            <span className="archive-confirm-q"> </span>
                            <button className="action-btn confirm-yes" title="Təsdiq et"
                              onClick={(e) => confirmArchive(e, p)}>
                              <Archive size={15} /><span>Təsdiq</span>
                            </button>
                            <button className="action-btn" title="Ləğv et"
                              onClick={cancelArchive}>
                              <span>Ləğv</span>
                            </button>
                          </div>
                        ) : (
                          <>
                            {!p.noFile && p.filename && (
                              <button className="action-btn" title="Faylı dəyiş (yenisini yüklə)"
                                disabled={busy === p.id}
                                onClick={(e) => { e.stopPropagation(); replaceTargetRef.current = p; replaceInputRef.current?.click(); }}>
                                <FileUp size={15} /><span>{tByText('Faylı dəyiş')}</span>
                              </button>
                            )}
                            <button className="action-btn action-btn-icon nospace"
                              onClick={(e) => { e.stopPropagation(); setModal({ mode: 'edit', pdf: p }); }} title="Redaktə et">
                              <Edit3 size={15} />
                            </button>
                            <button className="action-btn action-btn-icon nospace"
                              onClick={(e) => requestArchive(e, p)} title="Arxivə köçür">
                              <Archive size={15} />
                            </button>
                          </>
                        )}
                      </>
                    )}
                  </div>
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
        current={sheetsKind}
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
        onReport={(isAdmin || (role === 'viewer' && canHesabat(sheetsKind))) && onOpenSheets ? onOpenSheets : undefined}
        onNew={isAdmin ? () => setGmodal({ type: 'create', parentId: null }) : undefined}
      />
      {saveError && (
        <div className="empty-state error" style={{ margin: '8px 24px 0' }}>
          Yadda saxlanmadı: {saveError}
        </div>
      )}
      <br />
      {isAdmin && <MarqueeLayer m={mq} itemWord={mqWord} busy={mqBusy} onArchive={archiveSelected} onDelete={deleteSelected} />}
      <div className="home-wrap">
        <LogoFull size="large" />
        <h2 className="home-title">
          {/* the company line, the same as on İş Axışları */}
          {(settings?.org_title) || 'ABŞERON LOGİSTİKA MƏRKƏZİ'}<br />
          {(settings?.[pageTitleKey]) || pageTitleDefault}
          {isAdmin && settings && (
            <TitleEditButton
              heading="Başlığı dəyiş"
              nameLabel="Səhifə başlığı"
              name0={(settings?.[pageTitleKey]) || pageTitleDefault}
              onSave={({ name }) => saveSettings({ [pageTitleKey]: name })}
            />
          )}
        </h2>

        <div className="process-list">
          {loading && <div className="empty-state"><Loader2 size="page" label="Yüklənir..." /></div>}
          {error && !loading && <div className="empty-state error">{error}</div>}
          {noResults && <div className="empty-state">Heç bir qrup yoxdur</div>}
      {(isAdmin || (role === 'viewer' && canHesabat(sheetsKind))) && !loading && onOpenSheets && (
            <button className="process-item create-btn sheets-open-btn" onClick={onOpenSheets}>
              <div className="num"><FileSpreadsheet size={20} /></div>
              <div className="label">{sheetsLabel ? t(`${sheetsKind}.open_sheets`, sheetsLabel) : sheetsKind === 'templates' ? t('templates.open_sheets', 'Şablonların hesabatı') : t('pdfs.open_sheets', 'Normativ sənədlərin hesabatı')}</div>
            </button>
          )}
      {isAdmin && !loading && (
            <button className="process-item create-btn" onClick={() => setGmodal({ type: 'create', parentId: null })}>
              <div className="num"><FolderPlus size={20} /></div>
              <div className="label">{t('home.new_group', 'Yeni qrup yarat')}</div>
            </button>
          )}

          {isAdmin && draggingGroupId != null && normPid(groups.find(g => g.id === draggingGroupId) || {}) !== null && (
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

          {isAdmin && !loading && !error && archived.length > 0 && (() => {
            const items = archived.filter(Boolean).filter(matches);
            if (q && items.length === 0) return null;
            return (
              <ArchiveSection
                items={items}
                total={archived.length}
                open={q ? true : archiveOpen}
                onToggle={() => setArchiveOpen(v => !v)}
                statusMeta={withStatus ? DOC_STATUS_META : null}
                onRestore={unarchivePdf}
                onDelete={deleteArchivedPdf}
                meta={(p) => (p.size ? <span>{p.filename ? <FileTypePill filename={p.filename} className="ft-inline" /> : null} {fmtSize(p.size)}</span> : (p.noFile ? <span>Faylsız</span> : null))}
                extra={(p) => (p.noFile && !p.size ? null : (
                  <button className="action-btn" onClick={() => viewPdf(p)} disabled={busy === p.id} title={rawByText('Bax')}>
                    {busy === p.id ? <Loader2 size={15} className="spin" /> : <Eye size={15} />}
                    <span>{tByText('Bax')}</span>
                  </button>
                ))}
              />
            );
          })()}
        </div>
      </div>

      {modal && (
        <PdfFormModal
          mode={modal.mode}
          pdf={modal.pdf}
          groups={groups.filter(g => !isTempId(g.id))}
          defaultGroupId={modal.defaultGroupId}
          sheetOptions={modal.mode === 'create' ? sheetOptions : null}
          onClose={() => setModal(null)}
          onSave={handleModalSave}
        />
      )}
      {gmodal?.type === 'create' && (
        <NameModal heading={gmodal.parentId ? 'Yeni alt qrup' : 'Yeni qrup'} nameLabel="Qrup adı" namePlaceholder="Qrupun adı"
          saveLabel="Yarat" sheetOptions={sheetOptions} sheetPickAs="group" groups={groups}
          withTestSwitch={meIsDev() && !gmodal.parentId}
          onClose={() => setGmodal(null)} onSave={saveGroupCreate} />
      )}
      {gmodal?.type === 'rename' && (
        <NameModal heading="Qrupu adlandır" nameLabel="Qrup adı" name0={gmodal.group.name}
          onClose={() => setGmodal(null)} onSave={saveGroupRename} />
      )}
      <input ref={replaceInputRef} type="file" hidden accept=".pdf,.doc,.docx,.xls,.xlsx" onChange={onReplacePicked} />
      {restoreItem && (
        <RestoreDialog
          item={restoreItem}
          groups={groups}
          onConfirm={confirmRestorePdf}
          onClose={() => setRestoreItem(null)}
        />
      )}
    </>
  );
}

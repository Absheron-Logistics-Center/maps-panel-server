// DiagramSwitcher.jsx
// The chevron next to the diagram's name in the top bar: opens a small list of the
// other İş axışları of the SAME folder (with the numbers Home shows: 2.1, 2.2 …),
// so the admin can jump to the next one without going back to Home.
// Same rules as Home: cancelled diagrams are not listed, numbers follow Home's order.
// 1.9.42 (design A of 23.12.2026): the diagram's title itself is the button: one box with its
// folder, its number and its name ("Anbar logistikası › 1.1 Mal qəbulu ..."); the list has a search
// box and one-line rows like the folder list (number badge, name, status), the open one with a
// blue edge. The list is read when the diagram opens, so the folder and number can show at once.
// 1.9.45: the title box has two halves (still one box): the folder name opens the list of all
// folders; picking one shows that folder's diagrams. The diagram name opens this folder's diagrams.

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, Folder, ChevronRight, ChevronLeft } from 'lucide-react';
import './diagramTitle/diagramTitle.css';
import { api } from '../api/client.js';
import { PROCESS_STATUS_META } from './Status.jsx';
import { useLabels } from '../labels/LabelsContext.jsx';
import { MpLoader } from './loader/MpLoader.jsx';
import { orderRoots, rootNumber, inTestFolder } from './devTest/devTest.js';

let cache = { at: 0, data: null };   // the Home list, kept for 20 s so opening it again is instant

const pidOf = g => (g?.parentId == null || g.parentId === '' ? null : Number(g.parentId));

export default function DiagramSwitcher({ processId, onOpen, title }) {
  const { t } = useLabels();
  const [open, setOpen] = useState(false);   // false | 'folders' | 'items'
  const [fid, setFid] = useState(null);       // the folder whose diagrams are listed (null = this diagram's)
  const [data, setData] = useState(cache.data);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  const boxRef = useRef(null);
  const searchRef = useRef(null);

  // load (or refresh) the Home list when the diagram opens and when the menu opens
  useEffect(() => {
    setError('');
    if (cache.data && Date.now() - cache.at < 20000) { setData(cache.data); return; }
    api.listProcesses()
      .then(d => { cache = { at: Date.now(), data: d }; setData(d); })
      .catch(() => setError('Siyahı yüklənmədi'));
  }, [open, processId]);

  // close on outside click / Esc
  useEffect(() => {
    if (!open) return undefined;
    const onDown = e => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    const onKey = e => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    setTimeout(() => searchRef.current?.focus(), 30);
    setQ('');
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const view = useMemo(() => {
    if (!data) return null;
    const groups = data.groups || [];
    const procs = (data.processes || []).filter(Boolean);
    const me = procs.find(p => String(p.id) === String(processId));
    // folder number exactly as Home computes it (position among siblings, up the tree)
    const numberOf = g => {
      const parts = [];
      let cur = g;
      for (let k = 0; cur && k < 20; k++) {
        const pid = pidOf(cur);
        const sib = groups.filter(x => pidOf(x) === pid);
        // 1.9.43: top level numbered like Home: 1, 2 … then the test folders T1, T2 …
        parts.unshift(cur.realNo != null ? cur.realNo : pid == null ? rootNumber(cur, orderRoots(sib)) : sib.findIndex(s => s.id === cur.id) + 1);
        cur = pid != null ? groups.find(x => Number(x.id) === pid) : null;
      }
      return parts.join('.');
    };
    const itemsOf = (gid, no) => procs.filter(p => Number(p.groupId) === Number(gid) && p.status !== 'cancelled')
      .map((p, i) => ({ ...p, no: no ? `${no}.${i + 1}` : String(i + 1) }));
    // every folder, in Home's order (normal ones, then test folders), with its number and count
    const tree = [];
    const walk = (pid, depth) => {
      const sib = groups.filter(x => pidOf(x) === pid);
      for (const g of pid == null ? orderRoots(sib) : sib) {
        const no = numberOf(g);
        tree.push({ g, no, depth, count: itemsOf(g.id, no).length, test: inTestFolder(g, groups) });
        walk(Number(g.id), depth + 1);
      }
    };
    walk(null, 0);
    const homeId = me ? Number(me.groupId) : null;
    const curId = fid != null ? Number(fid) : homeId;
    const folder = groups.find(g => Number(g.id) === curId) || null;
    const homeFolder = groups.find(g => Number(g.id) === homeId) || null;
    const no = folder ? numberOf(folder) : '';
    const homeNo = homeFolder ? numberOf(homeFolder) : '';
    return {
      tree, folder, no, items: folder ? itemsOf(folder.id, no) : [],
      homeFolder, homeItems: homeFolder ? itemsOf(homeFolder.id, homeNo) : [],
      test: folder ? inTestFolder(folder, groups) : false,
      homeTest: homeFolder ? inTestFolder(homeFolder, groups) : false,
      other: folder && homeFolder && folder.id !== homeFolder.id
    };
  }, [data, processId, fid]);

  const s0 = q.trim().toLocaleLowerCase('az');
  const shown = useMemo(() => {
    const list = view?.items || [];
    if (!s0) return list;
    return list.filter(p => `${p.no} ${p.title || ''} ${p.subtitle || ''}`.toLocaleLowerCase('az').includes(s0));
  }, [view, s0]);
  const shownFolders = useMemo(() => {
    const list = view?.tree || [];
    if (!s0) return list;
    return list.filter(r => `${r.no} ${r.g.name}`.toLocaleLowerCase('az').includes(s0));
  }, [view, s0]);

  const me = view?.homeItems?.find(p => String(p.id) === String(processId));
  const name = title || me?.title || '...';
  const openAs = mode => { setFid(null); setOpen(o => (o === mode ? false : mode)); };
  const pickFolder = g => { setFid(Number(g.id)); setQ(''); setOpen('items'); setTimeout(() => searchRef.current?.focus(), 30); };
  const go = p => { setOpen(false); setFid(null); if (String(p.id) !== String(processId)) onOpen?.(p.id); };

  return (
    <div className="dsw dsw-a" ref={boxRef}>
      <div className={`dsw-title-btn dsw-two ${open ? 'open' : ''}`}>
        {view?.homeFolder && (
          <>
            <button type="button" className={`dsw-part dsw-part-folder ${open === 'folders' ? 'on' : ''}`} onClick={() => openAs('folders')}
              title="Qovluq seçin" aria-haspopup="listbox" aria-expanded={open === 'folders'}>
              <span className="dsw-crumb"><Folder size={14} aria-hidden="true" /><span>{view.homeFolder.name}</span></span>
            </button>
            <ChevronRight size={13} className="dsw-sep" aria-hidden="true" />
          </>
        )}
        <button type="button" className={`dsw-part dsw-part-item ${open === 'items' ? 'on' : ''}`} onClick={() => openAs('items')}
          title="Bu qovluğun iş axışları" aria-haspopup="listbox" aria-expanded={open === 'items'}>
          {me?.no && <span className={`dsw-badge ${view?.homeTest ? 'test' : ''}`}>{me.no}</span>}
          <b className="dsw-name">{name}</b>
          <ChevronDown size={15} className="dsw-caret" aria-hidden="true" />
        </button>
      </div>
      {open && (
        <div className="dsw-pop" role="listbox" aria-label={open === 'folders' ? 'Qovluqlar' : (view?.folder ? `${view.no} ${view.folder.name}` : 'Qovluq')}>
          {open === 'items' && view?.other && (
            <button type="button" className="dsw-back-row" onClick={() => { setOpen('folders'); setQ(''); }}>
              <ChevronLeft size={14} aria-hidden="true" /><span>Qovluqlar</span>
              <b><span className={`dsw-no ${view.test ? 'test' : ''}`}>{view.no}</span>{view.folder.name}</b>
            </button>
          )}
          <div className="dsw-search">
            <Search size={14} aria-hidden="true" />
            <input ref={searchRef} value={q} onChange={e => setQ(e.target.value)}
              placeholder={open === 'folders' ? 'Qovluq axtar...' : 'Bu qovluqda axtar...'}
              onKeyDown={e => {
                if (e.key !== 'Enter') return;
                if (open === 'folders' && shownFolders[0]) pickFolder(shownFolders[0].g);
                else if (open === 'items' && shown[0]) go(shown[0]);
              }} />
            {open === 'items' && view?.items?.length > 0 && <span className="dsw-count">{view.items.length}</span>}
            {open === 'folders' && view?.tree?.length > 0 && <span className="dsw-count">{view.tree.length}</span>}
          </div>
          <div className="dsw-list">
            {!data && !error && <div className="dsw-empty"><MpLoader size={14} label="Yüklənir…" /></div>}
            {error && <div className="dsw-empty">{error}</div>}
            {open === 'folders' && shownFolders.map(r => {
              const cur = view.homeFolder && Number(r.g.id) === Number(view.homeFolder.id);
              return (
                <button key={r.g.id} type="button" className={`dsw-item dsw-folder-row ${cur ? 'current' : ''}`} role="option" aria-selected={cur}
                  style={{ paddingLeft: 12 + r.depth * 16 }} title={r.g.name} onClick={() => pickFolder(r.g)}>
                  <span className={`dsw-no ${r.test ? 'test' : ''}`}>{r.no}</span>
                  <Folder size={14} className="dsw-fico" aria-hidden="true" />
                  <span className="dsw-t">{r.g.name}</span>
                  <span className="dsw-fcount">{r.count}</span>
                  <ChevronRight size={14} className="dsw-fgo" aria-hidden="true" />
                </button>
              );
            })}
            {open === 'folders' && data && !shownFolders.length && <div className="dsw-empty">Tapılmadı</div>}
            {open === 'items' && data && view && !view.items.length && <div className="dsw-empty">Bu qovluqda iş axışı yoxdur</div>}
            {open === 'items' && shown.map(p => {
              const cur = String(p.id) === String(processId);
              const st = PROCESS_STATUS_META[p.status];
              return (
                <button key={p.id} className={`dsw-item ${cur ? 'current' : ''}`} role="option" aria-selected={cur}
                  title={p.title || ''} onClick={() => go(p)}>
                  <span className={`dsw-no ${view?.test ? 'test' : ''}`}>{p.no}</span>
                  <span className="dsw-t">{p.title || 'Adsız'}</span>
                  {st && <em className={`dsw-st ${st.cls}`}><st.Icon size={11} />{t(st.id, st.default)}</em>}
                </button>
              );
            })}
            {open === 'items' && data && view?.items?.length > 0 && !shown.length && <div className="dsw-empty">Tapılmadı</div>}
          </div>
        </div>
      )}
    </div>
  );
}

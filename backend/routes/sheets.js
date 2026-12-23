import { Router } from 'express';
import {
  SHEET_KINDS, readSheets, createSheetRow, updateSheetRow, archiveSheetRow,
  listSheetArchive, restoreSheetRow, linkInfo, setLink, applyLink, archiveAllRows, deleteAllRows, deleteSheetRow, deleteArchivedRow, unlinkAllRows, linkAllRows, linkCandidates, createSheetRows
} from '../services/sheetsStore.js';
import { hiddenItemIdsFor } from '../services/devOnly.js';

/*
  Hesabat API — /api/sheets/:kind/…   (kind = diagrams | pdfs | templates | jobs)

  GET    /:kind                    rows (always numbered 1..n)
  POST   /:kind                    new row
  POST   /:kind/bulk               { rows: [...] } many new rows at once (Excel import)
  PUT    /:kind/:id                edit a row
  POST   /:kind/:id/archive        move row to the Hesabat archive
  DELETE /:kind/:id                trash: off the page, kept in hesabat-deleted.json
  GET    /:kind/archive            archived rows
  POST   /:kind/all/archive        whole table -> archive
  DELETE /:kind/all                whole table -> hesabat-deleted.json
  POST   /:kind/archive/:id/restore
  DELETE /:kind/archive/:id        delete from the archive (kept in hesabat-deleted.json)
  GET    /:kind/all/link           rows that can be linked by name (+ folder)
  POST   /:kind/all/link           { ids? }  link all / only the chosen rows
  POST   /:kind/all/unlink         remove every link (rows and Home untouched)
  GET    /:kind/:id/link           linked Home item + differences
  PUT    /:kind/:id/link           { itemId | null }  link / unlink
  POST   /:kind/:id/link/apply     { choices: { field: 'home' | 'hesabat' } }
*/
const router = Router();

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Admin only' });
  next();
}
const kindOk = (req, _res, next) => (SHEET_KINDS[req.params.kind] ? next() : next('route'));
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).then((r) => res.json(r)).catch(next);

// 1.9.43: rows linked to items in the developer's test folders exist only for the developer;
// for everyone else they are left out and the rest are numbered 1..n again (display only)
// 1.9.44: also the rows of items in folders an İstifadəçi may not see (unlinked rows stay visible)
async function hiddenRows(req) {
  const ids = await hiddenItemIdsFor(req, req.params.kind).catch(() => new Set());
  return ids.size ? ids : null;
}
const visibleRows = (rows, hide, renumber) => {
  if (!hide) return rows;
  const out = rows.filter(r => r?.itemId == null || !hide.has(Number(r.itemId)));
  return renumber ? out.map((r, i) => ({ ...r, order: i + 1 })) : out;
};
async function guardRow(req, res, next) {
  try {
    const hide = await hiddenRows(req);
    if (!hide) return next();
    const row = (await readSheets(req.params.kind)).items.find(r => String(r.id) === String(req.params.id));
    if (row?.itemId != null && hide.has(Number(row.itemId))) return res.status(404).json({ error: 'Tapılmadı' });
    next();
  } catch (e) { next(e); }
}

router.get('/:kind', kindOk, wrap(async (req) => ({ kind: req.params.kind, items: visibleRows((await readSheets(req.params.kind)).items, await hiddenRows(req), true) })));
router.get('/:kind/archive', kindOk, wrap(async (req) => ({ kind: req.params.kind, items: visibleRows(await listSheetArchive(req.params.kind), await hiddenRows(req), false) })));

router.post('/:kind', kindOk, requireAdmin, async (req, res, next) => {
  try { res.status(201).json(await createSheetRow(req.params.kind, req.body || {})); } catch (e) { next(e); }
});
router.post('/:kind/bulk', kindOk, requireAdmin, wrap((req) => createSheetRows(req.params.kind, req.body?.rows || [])));
router.post('/:kind/all/archive', kindOk, requireAdmin, wrap(async (req) => {
  // 1.9.43: an admin's "all" never reaches the developer's hidden rows
  const hide = await hiddenRows(req);
  if (!hide) return archiveAllRows(req.params.kind);
  for (const r of visibleRows((await readSheets(req.params.kind)).items, hide, false)) await archiveSheetRow(req.params.kind, r.id);
  return { ok: true, items: visibleRows((await readSheets(req.params.kind)).items, hide, true) };
}));
router.delete('/:kind/all', kindOk, requireAdmin, wrap(async (req) => {
  const hide = await hiddenRows(req);
  if (!hide) return deleteAllRows(req.params.kind);
  for (const r of visibleRows((await readSheets(req.params.kind)).items, hide, false)) await deleteSheetRow(req.params.kind, r.id);
  return { ok: true, items: visibleRows((await readSheets(req.params.kind)).items, hide, true) };
}));
router.get('/:kind/all/link', kindOk, wrap(async (req) => {
  const out = await linkCandidates(req.params.kind);
  const hide = await hiddenRows(req);
  return hide ? { ...out, items: (out.items || []).filter(c => !hide.has(Number(c.itemId))) } : out;
}));
router.post('/:kind/all/link', kindOk, requireAdmin, wrap(async (req) => {
  const hide = await hiddenRows(req);
  if (!hide) return linkAllRows(req.params.kind, req.body?.ids);
  const seen = new Set(visibleRows((await readSheets(req.params.kind)).items, hide, false).map(r => String(r.id)));
  const ids = (Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [...seen]).filter(id => seen.has(id));
  const out = await linkAllRows(req.params.kind, ids);
  // never link a visible row to a hidden item
  for (const r of (await readSheets(req.params.kind)).items) if (seen.has(String(r.id)) && r.itemId != null && hide.has(Number(r.itemId))) await setLink(req.params.kind, r.id, null);
  return { ...out, items: visibleRows(out.items || [], hide, true) };
}));
router.post('/:kind/all/unlink', kindOk, requireAdmin, wrap(async (req) => {
  const hide = await hiddenRows(req);
  if (!hide) return unlinkAllRows(req.params.kind);
  for (const r of visibleRows((await readSheets(req.params.kind)).items, hide, false)) if (r.itemId != null) await setLink(req.params.kind, r.id, null);
  return { ok: true, items: visibleRows((await readSheets(req.params.kind)).items, hide, true) };
}));
router.delete('/:kind/archive/:id', kindOk, requireAdmin, wrap((req) => deleteArchivedRow(req.params.kind, req.params.id)));
router.post('/:kind/archive/:id/restore', kindOk, requireAdmin, wrap((req) => restoreSheetRow(req.params.kind, req.params.id)));

router.get('/:kind/:id/link', kindOk, guardRow, wrap((req) => linkInfo(req.params.kind, req.params.id)));
router.put('/:kind/:id/link', kindOk, guardRow, requireAdmin, wrap((req) => setLink(req.params.kind, req.params.id, req.body?.itemId ?? null)));
router.post('/:kind/:id/link/apply', kindOk, guardRow, requireAdmin, wrap((req) => applyLink(req.params.kind, req.params.id, req.body?.choices || {})));

router.post('/:kind/:id/archive', kindOk, guardRow, requireAdmin, wrap((req) => archiveSheetRow(req.params.kind, req.params.id)));
router.put('/:kind/:id', kindOk, guardRow, requireAdmin, wrap((req) => updateSheetRow(req.params.kind, req.params.id, req.body || {})));
router.delete('/:kind/:id', kindOk, guardRow, requireAdmin, wrap((req) => deleteSheetRow(req.params.kind, req.params.id)));

export default router;

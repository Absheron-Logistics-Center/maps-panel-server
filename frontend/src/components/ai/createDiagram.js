// createDiagram.js: the "create_diagram" action, shared by every page that runs the assistant's
// actions (the folder list and a diagram page). Before 1.8.29 only the folder list knew it, so a
// diagram built while a diagram was open ended as "Naməlum əməliyyat: create_diagram".
//
// The folder: groupId when it exists, otherwise the folder named in groupName / folder / group
// (matched by name), otherwise `fallbackGroupId`. A ready diagram (a.diagram: lanes, nodes,
// edges, width, height, e.g. a Visio file converted in the browser) is saved as it is; anything
// else is built from the assistant's spec.
import { api } from '../../api/client.js';
import { buildFromSpec } from './aiBuild.js';
import { laidOutForAction } from './tidyLayout.js';
import { folderByName } from './folderMatch.js';

export async function createDiagramAction(a, { groups, fallbackGroupId = null } = {}) {
  let gs = groups;
  if (!gs) {
    const data = await api.listProcesses();
    gs = (data.groups || []).map(g => ({ id: Number(g.id), name: g.name }));
  }
  const has = (id) => id != null && gs.some(g => Number(g.id) === Number(id));
  let gid = has(a.groupId) ? Number(a.groupId) : null;
  if (gid == null) {
    const named = a.groupName || a.folder || a.group;
    const g = named ? folderByName(named, gs) : null;
    if (g) gid = Number(g.id);
  }
  if (gid == null && has(fallbackGroupId)) gid = Number(fallbackGroupId);
  if (gid == null) throw new Error(`"${a.title || 'diaqram'}" üçün qovluq tapılmadı, diaqram yaradılmadı.`);

  // laid out by ELK + libavoid (ai/tidyLayout.js), the same as Visio / Excel / PDF files
  const built = await laidOutForAction(a, buildFromSpec);
  const p = await api.createProcess({
    title: a.title || a.diagram?.title || 'Yeni diaqram',
    subtitle: a.subtitle || a.diagram?.subtitle || '',
    groupId: gid,
    width: built.width,
    height: built.height,
    lanes: built.lanes,
    nodes: built.nodes,
    edges: built.edges
  });
  const gName = gs.find(g => Number(g.id) === gid)?.name || `#${gid}`;
  return { process: p, groupId: gid, groupName: gName, nodes: built.nodes.length, edges: built.edges.length };
}

// pointTargets.js: where the live cursor "clicks" before a confirmed action runs (1.8.40).
// Each action maps to the element a person would click on the screen: the diagram's row and its
// archive button, the folder's download button, the report card ... An element that is not on the
// screen (a folder closed in the list, another page) is skipped: the action still runs.
const row = (id) => `[data-sel="p:${id}"]`;
const folder = (id) => `[data-sel="g:${id}"]`;

export function pointSteps(a, ctx) {
  const pid = a.processId ?? (a.processNo != null ? (ctx?.processes || []).find(p => String(p.no) === String(a.processNo))?.id : null);
  const gid = a.groupId ?? (a.groupNo != null ? (ctx?.groups || []).find(g => String(g.no) === String(a.groupNo))?.id : null);
  const title = (pid != null ? (ctx?.processes || []).find(p => String(p.id) === String(pid)) : null);
  const name = title ? `${title.no || ''} ${title.title || ''}`.trim() : '';
  switch (a.type) {
    case 'open_sheets': return [{ sel: '.sheets-open-btn', label: 'İş axışların hesabatını açır' }];
    // 1.9.22: the section's button in the top menu (or its tile on the home page)
    case 'open_page': {
      const kind = { 'is-axislari': 'diagrams', 'normativ-senedler': 'pdfs', sablonlar: 'templates', 'vezife-telimatlari': 'jobs',
        diagrams: 'diagrams', pdfs: 'pdfs', templates: 'templates', jobs: 'jobs' }[a.page];
      const name = { diagrams: 'İş Axışları', pdfs: 'Normativ Sənədlər', templates: 'Şablonlar', jobs: 'Vəzifə Təlimatları' }[kind];
      return kind ? [{ sel: `[data-live="hub-${kind}"]`, label: `${name}${a.hesabat ? ' hesabatını' : ''} açır` }] : [];
    }
    case 'open_diagram': return [{ sel: row(pid), label: `${name || 'diaqramı'} açır` }];
    case 'open_archive': return [{ sel: '[data-live="archive"]', label: 'arxivi açır' }];
    case 'archive_diagram':
    case 'delete_diagram': return [{ sel: row(pid), label: name || 'diaqram', hover: true }, { sel: `${row(pid)} .action-btn[title="Arxivə köçür"]`, label: 'arxivə köçürür' }];
    case 'rename_diagram': return [{ sel: `${row(pid)} .action-btn[title="Redaktə et"]`, label: 'adını dəyişir' }];
    case 'move_diagram': return [{ sel: row(pid), label: name || 'diaqram', hover: true }, { sel: folder(gid), label: 'bu qovluğa köçürür' }];
    case 'export_folder': return [{ sel: `${folder(gid)} .group-act-btn[title="Yüklə"]`, label: `${String(a.format || 'pdf').toUpperCase()} yükləyir` }];
    case 'export_diagram': return [{ sel: row(pid), label: `${String(a.format || 'pdf').toUpperCase()} yükləyir` }];
    case 'create_diagram': return gid != null ? [{ sel: folder(gid), label: 'yeni diaqramı bu qovluğa qoyur' }] : [];
    case 'create_group': return [{ sel: '.process-item.create-btn:not(.sheets-open-btn)', label: 'yeni qovluq yaradır' }];
    case 'rename_group':
    case 'archive_group':
    case 'delete_group': return [{ sel: folder(gid), label: a.type === 'rename_group' ? 'qovluğun adını dəyişir' : 'qovluğu arxivə köçürür' }];
    default: return [];
  }
}

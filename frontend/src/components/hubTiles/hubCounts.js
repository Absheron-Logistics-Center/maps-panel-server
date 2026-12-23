// hubCounts.js (1.9.31): how many items each section has, for the count under each hub tile.
// Uses the same readers as the (i) statistics (hubStats/HubStats.jsx); archived items are not counted.
import { useEffect, useState } from 'react';
import { SECTIONS, loadSections } from '../hubStats/HubStats.jsx';

export const COUNT_WORD = { diagrams: 'diaqram', pdfs: 'sənəd', templates: 'şablon', jobs: 'təlimat' };

export function useHubCounts() {
  const [counts, setCounts] = useState({});
  useEffect(() => {
    let alive = true;
    loadSections(SECTIONS).then(data => {
      if (!alive) return;
      const out = {};
      for (const s of SECTIONS) {
        const r = data[s.kind];
        if (!r) continue;
        const list = s.list(r);
        out[s.kind] = (Array.isArray(list) ? list : []).filter(x => !x?.archived).length;
      }
      setCounts(out);
    }).catch(() => {});
    return () => { alive = false; };
  }, []);
  return counts;
}

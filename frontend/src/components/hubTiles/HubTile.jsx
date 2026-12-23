// HubTile.jsx (1.9.31): one section tile on the hub page, design A of 22.12.2026:
// thin border and 8px corners like the folder rows, the section's icon on a soft square,
// title, subtitle and how many items the section has. 1.9.34: the owner's animated icons (HubGif.jsx). Admins keep the pencil (TitleEditButton).
import TitleEditButton from '../TitleEditButton.jsx';
import { COUNT_WORD } from './hubCounts.js';
import { useState } from 'react';
import HubGif from './HubGif.jsx';
import './hubTiles.css';

export default function HubTile({ kind, title, sub, count, onPick, canEdit, titleKey, subKey, onSave }) {
  // 1.9.34: the icon animates while the pointer (or keyboard focus) is on the tile
  const [hot, setHot] = useState(false);
  return (
    <div className="tile-wrap hub-tile-wrap" data-pr={`tile-${kind}`}>
      <button className="section-tile hub-tile" data-live={`hub-${kind}`} onClick={() => onPick(kind)}
        onMouseEnter={() => setHot(true)} onMouseLeave={() => setHot(false)}
        onFocus={() => setHot(true)} onBlur={() => setHot(false)}>
        <span className="hub-tile-icon"><HubGif kind={kind} playing={hot} /></span>
        <span className="section-tile-title">{title}</span>
        <span className="section-tile-sub">{sub}</span>
        {count != null && <span className="hub-tile-count">{count} {COUNT_WORD[kind]}</span>}
      </button>
      {canEdit && (
        <div className="tile-edit">
          <TitleEditButton
            heading="Bölmə adını dəyiş"
            nameLabel="Başlıq"
            name0={title}
            withSubtitle subtitleLabel="Alt yazı"
            subtitle0={sub}
            onSave={({ name, subtitle }) => onSave({ [titleKey]: name, [subKey]: subtitle })}
          />
        </div>
      )}
    </div>
  );
}

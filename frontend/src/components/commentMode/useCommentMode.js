// useCommentMode.js (2.2.10): the editor's "Şərh" tab. While it is on, the mouse over the diagram
// is a comment cursor and a click on the diagram opens a new comment right there (the comments
// layer listens for 'mp-comment-new', as the old "Şərh yaz" menu item did). The click does
// nothing else (no box gets selected or moved). One comment per click of the tab; Esc turns it off.
import { useEffect, useState } from 'react';
import { textOn } from '../../comments/look.js';
import './commentMode.css';

const AREA = '.diagram-container';
const SKIP = '.cm-card, .cm-ctx, .editor-sidebar, .pill-row, .sel-ctx-menu, .canvas-add-menu, button, input, textarea, select';

// 2.2.12: the comment cursor (a speech bubble with +, its tail is the tip) in the user's colour
export function commentCursor(color) {
  const hex = /^#[0-9a-f]{6}$/i.test(color || '') ? color : '#3a7894';
  const c = encodeURIComponent(hex);
  const plus = encodeURIComponent(textOn(hex));   // dark + on a light colour
  const bubble = 'M7.9 20A9 9 0 1 0 4 16.1L2 22Z';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">`
    + `<path d="${bubble}" fill="#ffffff" stroke="#ffffff" stroke-width="4"/>`
    + `<path d="${bubble}" fill="${c}" stroke="${c}" stroke-width="2"/>`
    + `<path d="M8 12h8M12 8v8" stroke="${plus}" stroke-width="2.2"/></svg>`;
  return `url("data:image/svg+xml;charset=utf-8,${svg.replace(/"/g, "'").replace(/</g, '%3C').replace(/>/g, '%3E').replace(/#(?![0-9a-f])/gi, '%23').replace(/#/g, '%23')}") 3 23`;
}

export function useCommentMode() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!on) return undefined;
    document.body.style.setProperty('--cm-cursor', commentCursor(window.__mpMyColor || window.__mpCommentColor));
    document.body.classList.add('mp-commenting');
    const inArea = (t) => t?.closest?.(AREA) && !t.closest(SKIP);
    // swallow the press so the diagram does not select or drag anything
    const block = (e) => { if (inArea(e.target)) { e.preventDefault(); e.stopPropagation(); } };
    const click = (e) => {
      if (!inArea(e.target)) return;
      e.preventDefault(); e.stopPropagation();
      window.dispatchEvent(new CustomEvent('mp-comment-new', { detail: { x: e.clientX, y: e.clientY } }));
      setOn(false);
    };
    const key = (e) => { if (e.key === 'Escape') setOn(false); };
    document.addEventListener('pointerdown', block, true);
    document.addEventListener('mousedown', block, true);
    document.addEventListener('dblclick', block, true);
    document.addEventListener('click', click, true);
    document.addEventListener('keydown', key);
    return () => {
      document.body.classList.remove('mp-commenting');
      document.removeEventListener('pointerdown', block, true);
      document.removeEventListener('mousedown', block, true);
      document.removeEventListener('dblclick', block, true);
      document.removeEventListener('click', click, true);
      document.removeEventListener('keydown', key);
    };
  }, [on]);
  return [on, setOn];
}

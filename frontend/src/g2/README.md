# G2 corners

Every rounded shape of the app is drawn with Figma's smooth corner ("corner smoothing 60%"),
the real math, in every browser. No CSS `corner-shape`.

- `g2Math.js`: `g2Path(x, y, w, h, radii)`, the Figma corner (Bézier, arc of radius R, Bézier;
  zero curvature where it meets the edge). Used by the page engine and by Çap et / Word / PDF
  pictures (`printDiagramSvg.js`, `diagramExport.js`), so the diagram looks the same everywhere.
- `g2Engine.js`: started in `main.jsx`. It rewrites the style rules once so each background
  colour also lives in `--g2-bg` (and the real background goes through `var(--g2-bgp, ...)`),
  then for every rounded element paints an SVG of the G2 shape (fill + border) as its
  `border-image` and switches the native background off (`--g2-bgp: transparent`). Hover,
  focus, class changes, size changes and new elements are redrawn.

Write plain `border-radius` in CSS as usual. Left native on purpose: pills and circles (a full
radius is round in Figma too), backgrounds with a picture or gradient, borders that differ per
side, ::before / ::after shapes, and anything with class `g2-off`. Pictures (img, video, canvas)
get a G2 `clip-path`.

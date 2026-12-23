// hubIcons.jsx (1.9.32): the four section icons of the hub tiles, outline style as in the
// 22.12.2026 mockup. Paths from Tabler Icons 3.61 (MIT, tabler.io/icons): sitemap,
// file-type-pdf, file-certificate, id-badge-2. They take the colour of their parent (currentColor).
const P = {
  diagrams: [
    'M3 17a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v2a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2l0 -2',
    'M15 17a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v2a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2l0 -2',
    'M9 5a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v2a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2l0 -2',
    'M6 15v-1a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v1',
    'M12 9l0 3'
  ],
  pdfs: [
    'M14 3v4a1 1 0 0 0 1 1h4',
    'M5 12v-7a2 2 0 0 1 2 -2h7l5 5v4',
    'M5 18h1.5a1.5 1.5 0 0 0 0 -3h-1.5v6',
    'M17 18h2',
    'M20 15h-3v6',
    'M11 15v6h1a2 2 0 0 0 2 -2v-2a2 2 0 0 0 -2 -2h-1'
  ],
  templates: [
    'M14 3v4a1 1 0 0 0 1 1h4',
    'M5 8v-3a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2h-5',
    'M3 14a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
    'M4.5 17l-1.5 5l3 -1.5l3 1.5l-1.5 -5'
  ],
  jobs: [
    'M7 12h3v4h-3l0 -4',
    'M10 6h-6a1 1 0 0 0 -1 1v12a1 1 0 0 0 1 1h16a1 1 0 0 0 1 -1v-12a1 1 0 0 0 -1 -1h-6',
    'M10 4a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v3a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1l0 -3',
    'M14 16h2',
    'M14 12h4'
  ]
};

export default function HubIcon({ kind, size = 40 }) {
  const paths = P[kind] || P.diagrams;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths.map((d, i) => <path key={i} d={d} />)}
    </svg>
  );
}

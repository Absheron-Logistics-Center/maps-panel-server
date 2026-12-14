// ArchiveDownIcon.jsx: an archive box with an arrow going in ("put into the archive"),
// drawn in the same line style as the other (lucide) icons of the folder rows.
export default function ArchiveDownIcon({ size = 16, strokeWidth = 2 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2.5" y="3" width="19" height="5" rx="1.2" />
      <path d="M4.5 8v10.5a2 2 0 0 0 2 2H9" />
      <path d="M19.5 8v10.5a2 2 0 0 1-2 2H15" />
      <path d="M12 11.5v8.5" />
      <path d="m9 17 3 3 3-3" />
    </svg>
  );
}

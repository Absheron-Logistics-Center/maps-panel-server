// inkSvg.js (2.2.29): the Çək drawings for Çap et, PDF and the picture export (when "Çapda və
// PDF-də göstər" is on). Same coordinates as the canvas.
import { strokePath, strokeLook } from './inkStore.js';

const safeColor = c => (/^#[0-9a-f]{3,8}$/i.test(String(c || '')) ? c : '#111827');
export function inkMarkup(process) {
  if (process?.inkPrint === false || !Array.isArray(process?.ink)) return '';
  return process.ink.filter(s => s && Array.isArray(s.points) && s.points.length).map(s => {
    const look = strokeLook({ ...s, color: safeColor(s.color), width: Number(s.width) || 2 });
    return `<path d="${strokePath(s.points)}" fill="none" stroke="${look.stroke}" stroke-width="${look.strokeWidth}" opacity="${look.opacity}" stroke-linecap="round" stroke-linejoin="round" />`;
  }).join('');
}

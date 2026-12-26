// Vercel only forwards (2.4.3, owner's decision: ONE panel, on the work server).
// Every address of the Vercel site goes to the SAME page on the server:
//   from the company network -> the office address   (MP_OFFICE_URL, default http://172.25.60.81:4000/maps-panel)
//   from anywhere else        -> the Tailscale link   (MP_REDIRECT_URL, default https://maps-panel-server.tail0c483d.ts.net/maps-panel)
// "Company network" = the visitor's public internet address is in MP_OFFICE_IPS (comma list; an entry
// ending with "." is a prefix, e.g. "85.132.108."). Default: the office address Tailscale showed.
// Open <vercel-site>/_ip to see which address Vercel sees and where it would send you.
// vercel.json sends every path here as ?p=/the/path. No data, no MongoDB, no copy of the panel.

const trimEnd = (s) => String(s || '').trim().replace(/\/+$/, '');
const OFFICE_URL = trimEnd(process.env.MP_OFFICE_URL) || 'http://172.25.60.81:4000/maps-panel';
const REMOTE_URL = trimEnd(process.env.MP_REDIRECT_URL) || 'https://maps-panel-server.tail0c483d.ts.net/maps-panel';
const OFFICE_IPS = String(process.env.MP_OFFICE_IPS || '85.132.108.234').split(',').map((s) => s.trim()).filter(Boolean);

export function clientIp(headers = {}) {
  const real = String(headers['x-real-ip'] || '').trim();
  if (real) return real;
  return String(headers['x-forwarded-for'] || '').split(',')[0].trim();
}
export function inOffice(ip, list = OFFICE_IPS) {
  if (!ip) return false;
  return list.some((e) => (e.endsWith('.') || e.endsWith(':') ? ip.startsWith(e) : ip === e));
}
// the page path without the server's base path, never another site
export function cleanPath(p) {
  let s = String(p || '/');
  if (!s.startsWith('/') || s.startsWith('//')) s = '/';
  s = s.replace(/^\/maps-panel(?=\/|$)/, '') || '/';
  return s;
}
export function targetFor({ path, query, headers }) {
  const ip = clientIp(headers);
  const where = query.where === 'office' || query.where === 'remote' ? query.where : (inOffice(ip) ? 'office' : 'remote');
  const rest = Object.entries(query).filter(([k]) => k !== 'p' && k !== 'where')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(Array.isArray(v) ? v[0] : v)}`).join('&');
  const base = where === 'office' ? OFFICE_URL : REMOTE_URL;
  const p = cleanPath(path);
  return { ip, where, url: `${base}${p === '/' ? '/' : p}${rest ? '?' + rest : ''}` };
}

export default function handler(req, res) {
  const url = new URL(req.url, 'http://x');
  const query = Object.fromEntries(url.searchParams.entries());
  const path = query.p || url.pathname;
  const t = targetFor({ path, query, headers: req.headers });
  res.setHeader('Cache-Control', 'no-store');   // the choice depends on where the visitor is
  if (cleanPath(path) === '/_ip') {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end(`Vercel sizin ünvanınızı belə görür: ${t.ip || '(yoxdur)'}\nŞirkət şəbəkəsi: ${t.where === 'office' ? 'bəli' : 'xeyr'}\nGedəcəyiniz ünvan: ${t.where === 'office' ? OFFICE_URL : REMOTE_URL}/\nŞirkət ünvanları (MP_OFFICE_IPS): ${OFFICE_IPS.join(', ')}\n`);
    return;
  }
  res.statusCode = 302;
  res.setHeader('Location', t.url);
  res.end();
}

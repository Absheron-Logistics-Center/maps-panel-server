// tlsCert.js: HTTPS for the panel on the company network (1.9.11).
//
// Browsers give the microphone (voice chat) only to secure pages: https://, or http://localhost.
// The panel is opened as http://<server IP>, so the server also listens on HTTPS_PORT (4443) with a
// certificate it makes for itself on first start: no openssl, no npm package, no internet.
//
//   .mp-secrets/tls/key.pem + cert.pem   made here (self-signed, 10 years, this server's names + IPs)
//   HTTPS_CERT / HTTPS_KEY in .env        the company's own certificate files instead (preferred)
//   HTTPS_PORT=0                          no HTTPS
//
// A self-signed certificate shows a warning once per browser ("Advanced, proceed"); installing
// cert.pem as a trusted root on the PCs (developer page: "Sertifikatı yüklə") removes the warning.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT } from './updater.js';

const DIR = path.join(ROOT, '.mp-secrets', 'tls');
const KEY = path.join(DIR, 'key.pem');
const CERT = path.join(DIR, 'cert.pem');
const MADE = path.join(DIR, 'made-by-panel.json');

export const httpsState = { port: null, running: false, selfMade: false, error: null, names: [] };

/* ---------- a tiny DER (ASN.1) writer: just what a certificate needs ---------- */
function len(n) {
  if (n < 0x80) return Buffer.from([n]);
  const b = [];
  while (n > 0) { b.unshift(n & 0xff); n >>= 8; }
  return Buffer.from([0x80 | b.length, ...b]);
}
const tlv = (tag, body) => Buffer.concat([Buffer.from([tag]), len(body.length), body]);
const seq = (...items) => tlv(0x30, Buffer.concat(items));
const set = (...items) => tlv(0x31, Buffer.concat(items));
const ctx = (n, body) => tlv(0xa0 + n, body);                 // [n] EXPLICIT, constructed
function int(buf) {
  let b = Buffer.from(buf);
  while (b.length > 1 && b[0] === 0 && !(b[1] & 0x80)) b = b.subarray(1);
  if (b[0] & 0x80) b = Buffer.concat([Buffer.from([0]), b]);
  return tlv(0x02, b);
}
function oid(s) {
  const p = s.split('.').map(Number);
  const out = [40 * p[0] + p[1]];
  for (const v of p.slice(2)) {
    const bytes = [v & 0x7f];
    let x = v >> 7;
    while (x > 0) { bytes.unshift(0x80 | (x & 0x7f)); x >>= 7; }
    out.push(...bytes);
  }
  return tlv(0x06, Buffer.from(out));
}
const utf8 = s => tlv(0x0c, Buffer.from(s, 'utf8'));
const bits = b => tlv(0x03, Buffer.concat([Buffer.from([0]), b]));
const octets = b => tlv(0x04, b);
const NULL = Buffer.from([0x05, 0x00]);
function time(d) {
  const p = n => String(n).padStart(2, '0');
  const y = d.getUTCFullYear();
  const s = `${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
  return y < 2050 ? tlv(0x17, Buffer.from(`${String(y).slice(2)}${s}`)) : tlv(0x18, Buffer.from(`${y}${s}`));
}

/** This server's names and IPv4 addresses (what the PCs type in the address bar). */
export function serverNames() {
  const dns = new Set(['localhost']);
  try { const h = os.hostname(); if (h) dns.add(h.toLowerCase()); } catch { /* ignore */ }
  for (const extra of String(process.env.HTTPS_NAMES || '').split(/[,\s]+/).filter(Boolean)) {
    if (!/^\d+\.\d+\.\d+\.\d+$/.test(extra)) dns.add(extra.toLowerCase());
  }
  const ips = new Set(['127.0.0.1']);
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' || a.family === 4) ips.add(a.address);
  }
  for (const extra of String(process.env.HTTPS_NAMES || '').split(/[,\s]+/).filter(Boolean)) {
    if (/^\d+\.\d+\.\d+\.\d+$/.test(extra)) ips.add(extra);
  }
  return { dns: [...dns], ips: [...ips] };
}

/** A self-signed certificate for these names, signed with a new RSA key. */
export function makeCertificate({ dns, ips }, years = 10) {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const sha256rsa = seq(oid('1.2.840.113549.1.1.11'), NULL);
  const name = seq(set(seq(oid('2.5.4.3'), utf8('Map-Panel'))), set(seq(oid('2.5.4.10'), utf8('Map-Panel server'))));
  const from = new Date(Date.now() - 86400000);
  const to = new Date(from.getTime() + years * 365 * 86400000);
  const san = seq(
    ...dns.map(d => tlv(0x82, Buffer.from(d, 'ascii'))),
    ...ips.map(ip => tlv(0x87, Buffer.from(ip.split('.').map(Number))))
  );
  const exts = seq(
    seq(oid('2.5.29.17'), octets(san)),                                               // subjectAltName
    seq(oid('2.5.29.15'), tlv(0x01, Buffer.from([0xff])), octets(tlv(0x03, Buffer.from([0x05, 0xa0])))), // keyUsage: digitalSignature, keyEncipherment
    seq(oid('2.5.29.37'), octets(seq(oid('1.3.6.1.5.5.7.3.1'))))                     // extKeyUsage: serverAuth
  );
  const tbs = seq(
    ctx(0, int(Buffer.from([2]))),                                                   // v3
    int(crypto.randomBytes(16)),
    sha256rsa,
    name,
    seq(time(from), time(to)),
    name,
    publicKey.export({ type: 'spki', format: 'der' }),
    tlv(0xa3, exts)
  );
  const sig = crypto.sign('sha256', tbs, privateKey);
  const der = seq(tbs, sha256rsa, bits(sig));
  const pem = `-----BEGIN CERTIFICATE-----\n${der.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`;
  return { key: privateKey.export({ type: 'pkcs8', format: 'pem' }), cert: pem };
}

/** { key, cert } for the HTTPS server: the company's files, the panel's own, or a new one. */
export function tlsFiles() {
  if (process.env.HTTPS_CERT && process.env.HTTPS_KEY) {
    httpsState.selfMade = false;
    return { key: fs.readFileSync(process.env.HTTPS_KEY), cert: fs.readFileSync(process.env.HTTPS_CERT) };
  }
  const names = serverNames();
  let made = null;
  try { made = JSON.parse(fs.readFileSync(MADE, 'utf8')); } catch { /* none yet */ }
  const have = fs.existsSync(KEY) && fs.existsSync(CERT);
  // the panel's own certificate is made again only when this server got a new name / IP
  const covers = made && names.ips.every(ip => made.ips?.includes(ip)) && names.dns.every(d => made.dns?.includes(d));
  if (!have || (made && !covers)) {
    const c = makeCertificate(names);
    fs.mkdirSync(DIR, { recursive: true });
    fs.writeFileSync(KEY, c.key, { mode: 0o600 });
    fs.writeFileSync(CERT, c.cert);
    fs.writeFileSync(MADE, JSON.stringify({ at: new Date().toISOString(), ...names }, null, 2));
    made = names;
  }
  httpsState.selfMade = !!made;
  httpsState.names = [...(made?.dns || []), ...(made?.ips || [])];
  return { key: fs.readFileSync(KEY), cert: fs.readFileSync(CERT) };
}

/** The certificate the PCs can install as trusted (developer page). */
export function certificatePem() {
  try { return fs.readFileSync(process.env.HTTPS_CERT && process.env.HTTPS_KEY ? process.env.HTTPS_CERT : CERT); } catch { return null; }
}

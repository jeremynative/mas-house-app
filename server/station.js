// Ma's House Station: runs on the PC at the house.
//   - recognises artworks from phone photos (image model runs on this PC, nothing is sent to a third party)
//   - adds new artworks to the Airtable inventory            (admin)
//   - prints labels on any printer installed on this PC      (admin)
// Start:  npm start      (in this folder)
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import sharp from 'sharp';
import { pipeline, RawImage, env } from '@huggingface/transformers';
import { loadCatalog, AIRTABLE_BASE, ARTWORK_TABLE } from './catalog.js';

const here = import.meta.dirname;
const dataDir = path.join(os.homedir(), '.mas-house-station');
fs.mkdirSync(path.join(dataDir, 'images'), { recursive: true });
env.cacheDir = path.join(dataDir, 'models'); // short path: Windows cannot open very long ones

// ---- settings (server/.env) -------------------------------------------------
const envFile = path.join(here, '.env');
const cfg = {};
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m) cfg[m[1]] = m[2];
  }
}
if (!cfg.STATION_ADMIN_KEY) {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  cfg.STATION_ADMIN_KEY = Array.from(crypto.randomBytes(8), (b) => abc[b % abc.length]).join('').replace(/(.{4})/, '$1-');
  fs.appendFileSync(envFile, `${fs.existsSync(envFile) ? '\n' : ''}STATION_ADMIN_KEY=${cfg.STATION_ADMIN_KEY}\n`);
}
const PORT = Number(cfg.PORT || 8790);
const AIRTABLE_TOKEN = cfg.AIRTABLE_TOKEN || '';

// ---- image recognition ------------------------------------------------------
let extractor;
export async function loadModel() { extractor ||= await pipeline('image-feature-extraction', 'Xenova/dinov2-small', { dtype: 'fp32' }); }
async function embed(buf) {
  const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = await extractor(new RawImage(new Uint8ClampedArray(data), info.width, info.height, 3));
  const v = Float32Array.from(out.data.slice(0, out.dims[out.dims.length - 1]));
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n) || 1;
  return v.map((x) => x / n);
}

// Where is the artwork in the picture? The wall colour is read from the picture's edges;
// the artwork is the block of rows and columns that differ from it.
async function findArtwork(buf) {
  const { data, info } = await sharp(buf).resize(96).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const edge = [[], [], []];
  const m = Math.max(1, Math.round(Math.min(width, height) * 0.04));
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (x >= m && x < width - m && y >= m && y < height - m) continue;
    const i = (y * width + x) * 3;
    for (let c = 0; c < 3; c++) edge[c].push(data[i + c]);
  }
  const med = edge.map((v) => v.sort((a, b) => a - b)[v.length >> 1]);
  const cols = new Float32Array(width), rows = new Float32Array(height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 3;
    if (Math.abs(data[i] - med[0]) + Math.abs(data[i + 1] - med[1]) + Math.abs(data[i + 2] - med[2]) > 48) { cols[x]++; rows[y]++; }
  }
  const span = (v, other) => {
    let lo = -1, hi = -1;
    for (let i = 0; i < v.length; i++) if (v[i] > other * 0.12) { if (lo < 0) lo = i; hi = i; }
    return lo < 0 ? null : [lo, hi + 1];
  };
  const xs = span(cols, height), ys = span(rows, width);
  if (!xs || !ys) return null;
  const w = xs[1] - xs[0], h = ys[1] - ys[0];
  if (w < width * 0.2 || h < height * 0.2 || (w > width * 0.94 && h > height * 0.94)) return null;
  return { left: xs[0] / width, top: ys[0] / height, width: w / width, height: h / height };
}

// Two fingerprints per picture: the whole picture, and just the artwork found in it.
export async function fingerprints(input, opts = {}) {
  const buf = await sharp(input).rotate().resize(448, 448, { fit: 'inside' }).jpeg({ quality: 90 }).toBuffer();
  const out = [await embed(buf)];
  const box = await findArtwork(buf);
  if (box) {
    const m = await sharp(buf).metadata();
    const left = Math.min(m.width - 8, Math.round(box.left * m.width));
    const top = Math.min(m.height - 8, Math.round(box.top * m.height));
    const width = Math.max(8, Math.min(m.width - left, Math.round(box.width * m.width)));
    const height = Math.max(8, Math.min(m.height - top, Math.round(box.height * m.height)));
    out.push(await embed(await sharp(buf).extract({ left, top, width, height }).toBuffer()));
  }
  // A visitor's photo: the artwork is somewhere near the middle, so also try the middle of the picture.
  if (opts.query) {
    const m = await sharp(buf).metadata();
    for (const f of [0.78, 0.58]) {
      const width = Math.round(m.width * f), height = Math.round(m.height * f);
      out.push(await embed(await sharp(buf).extract({ left: (m.width - width) >> 1, top: (m.height - height) >> 1, width, height }).toBuffer()));
    }
  }
  return out;
}
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

export function match(photoPrints, index) {
  const scored = index.map((c) => ({
    id: c.id, score: Math.max(...c.v.flatMap((a) => photoPrints.map((b) => dot(a, b)))),
  })).sort((a, b) => b.score - a.score).slice(0, 5);
  const [first, second] = scored;
  let result = 'none';
  if (first && first.score >= 0.55) result = first.score >= 0.7 && first.score - (second?.score ?? 0) >= 0.04 ? 'match' : 'maybe';
  return { result, matches: scored.map((s) => ({ id: s.id, score: Math.round(s.score * 1000) / 1000 })) };
}

// ---- catalog + index --------------------------------------------------------
let catalog = [];
let index = []; // { id, v: Float32Array[] }
const printsFile = path.join(dataDir, 'fingerprints.json');
let saved = fs.existsSync(printsFile) ? JSON.parse(fs.readFileSync(printsFile, 'utf8')) : {};
const stableKey = (it) => `${it.id}|${it.source === 'airtable' ? it.inv + it.title : it.image}`;

async function refresh() {
  const items = await loadCatalog(AIRTABLE_TOKEN);
  const next = [];
  let added = 0;
  for (const it of items) {
    if (it.kind !== 'artwork' || !it.image) continue;
    const key = stableKey(it);
    if (!saved[key]) {
      try {
        const r = await fetch(it.image, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        if (!r.ok) throw new Error(String(r.status));
        const prints = await fingerprints(Buffer.from(await r.arrayBuffer()));
        saved[key] = prints.map((v) => Buffer.from(v.buffer).toString('base64'));
        added++;
      } catch (e) {
        console.warn('  could not read image for', it.inv || it.id, it.title, '-', String(e.message || e));
        continue;
      }
    }
    next.push({ id: it.id, v: saved[key].map((b) => { const buf = Buffer.from(b, 'base64'); return new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4); }) });
  }
  const keep = new Set(items.map(stableKey));
  saved = Object.fromEntries(Object.entries(saved).filter(([k]) => keep.has(k)));
  if (added) fs.writeFileSync(printsFile, JSON.stringify(saved));
  catalog = items; index = next;
  console.log(`Catalog: ${items.length} items, ${next.length} artworks ready to scan${added ? ` (${added} new)` : ''}` +
    `${AIRTABLE_TOKEN ? ', Airtable connected' : ', store feed only (no AIRTABLE_TOKEN)'}`);
}

// ---- Airtable (admin) -------------------------------------------------------
async function airtable(method, url, body) {
  if (!AIRTABLE_TOKEN) throw Object.assign(new Error('Airtable is not connected. Add AIRTABLE_TOKEN to server/.env and restart the station.'), { status: 503 });
  const r = await fetch(url, {
    method, headers: { Authorization: `Bearer ${AIRTABLE_TOKEN}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(`Airtable: ${j?.error?.message || j?.error?.type || r.status}`), { status: 502 });
  return j;
}

async function addArtwork(a) {
  if (!a.title?.trim() || !a.artist?.trim()) throw Object.assign(new Error('Title and artist are needed.'), { status: 400 });
  const fields = { 'Artwork Title': a.title.trim(), 'Artist Name': [a.artist.trim()] };
  if (a.year) fields['Year'] = String(a.year).trim();
  if (a.medium) fields['Material'] = String(a.medium).trim();
  if (Number(a.heightIn) > 0) fields['Height (in) Dimensions'] = Number(a.heightIn);
  if (Number(a.widthIn) > 0) fields['Length (in) Dimensions'] = Number(a.widthIn);
  fields['Notes'] = [a.notes?.trim(), `Added from the Ma's House app (camera scan) ${new Date().toISOString().slice(0, 10)}.`].filter(Boolean).join('\n');
  const base = `https://api.airtable.com/v0/${AIRTABLE_BASE}/${ARTWORK_TABLE}`;
  // typecast links the artist by name (and makes a new artist record only if that name is not in the Artists table)
  const rec = await airtable('POST', base, { fields, typecast: true });
  if (a.image) {
    const jpg = await sharp(Buffer.from(a.image, 'base64')).rotate().resize(2400, 2400, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
    await airtable('POST', `https://content.airtable.com/v0/${AIRTABLE_BASE}/${rec.id}/${encodeURIComponent('Jpeg Image')}/uploadAttachment`,
      { contentType: 'image/jpeg', filename: `${a.title.trim().replace(/[^\w -]+/g, '').slice(0, 60) || 'artwork'}.jpg`, file: jpg.toString('base64') });
  }
  const full = await airtable('GET', `${base}/${rec.id}`);
  refresh().catch(() => {});
  return { recordId: rec.id, inventoryNumber: full.fields?.['Inventory Number'] ?? null,
    airtableUrl: `https://airtable.com/${AIRTABLE_BASE}/${ARTWORK_TABLE}/${rec.id}` };
}

// ---- printing (admin) -------------------------------------------------------
const ps = (args) => new Promise((resolve, reject) =>
  execFile('powershell', ['-NoProfile', '-NonInteractive', ...args], { windowsHide: true, timeout: 60000 },
    (err, stdout, stderr) => (err ? reject(new Error((stderr || err.message).trim().split('\n')[0])) : resolve(stdout))));

async function listPrinters() {
  const out = await ps(['-Command', 'Get-Printer | Select-Object Name,PrinterStatus | ConvertTo-Json -Compress']);
  const skip = /onenote|fax|xps|anydesk|adobe pdf|print to pdf/i;
  return [].concat(JSON.parse(out || '[]')).map((p) => p.Name).filter((n) => !skip.test(n));
}

async function label({ lines, widthIn, heightIn, printer, print }) {
  if (!Array.isArray(lines) || !lines.length || !(widthIn > 0.5 && widthIn <= 44) || !(heightIn > 0.5 && heightIn <= 44)) {
    throw Object.assign(new Error('Label needs text lines and a size.'), { status: 400 });
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mh-label-'));
  const linesFile = path.join(tmp, 'lines.json'), preview = path.join(tmp, 'preview.png');
  fs.writeFileSync(linesFile, JSON.stringify(lines.map((l) => String(l).slice(0, 300)).filter(Boolean)), 'utf8');
  const args = ['-File', path.join(here, 'print-label.ps1'), '-LinesFile', linesFile, '-WidthIn', String(widthIn), '-HeightIn', String(heightIn), '-PreviewPath', preview];
  if (print) {
    if (!(await listPrinters()).includes(printer)) throw Object.assign(new Error('Choose one of the station printers.'), { status: 400 });
    args.push('-Printer', printer, '-Print');
  }
  await ps(args);
  const png = fs.readFileSync(preview).toString('base64');
  fs.rmSync(tmp, { recursive: true, force: true });
  return { printed: !!print, preview: png };
}

// ---- web server -------------------------------------------------------------
const readBody = (req, max = 25e6) => new Promise((resolve, reject) => {
  const chunks = []; let size = 0;
  req.on('data', (c) => { size += c.length; if (size > max) { reject(Object.assign(new Error('Too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
  req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(Object.assign(new Error('Bad request'), { status: 400 })); } });
  req.on('error', reject);
});
const isAdmin = (req) => {
  const k = Buffer.from(String(req.headers['x-station-key'] || '').toUpperCase()), want = Buffer.from(cfg.STATION_ADMIN_KEY);
  return k.length === want.length && crypto.timingSafeEqual(k, want);
};

// The station can be reached from the internet (so scanning works on cell signal), so it limits how much
// work strangers can ask of it: a cap on scans per minute and at a time, and a lock after wrong admin keys.
const scans = { times: [], running: 0 };
const wrongKeys = { count: 0, until: 0 };
const busy = (msg, status = 429) => Object.assign(new Error(msg), { status });

const server = http.createServer(async (req, res) => {
  const send = (status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'content-type, x-station-key', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' });
    res.end(JSON.stringify(body));
  };
  try {
    const url = new URL(req.url, 'http://x');
    const route = `${req.method} ${url.pathname}`;
    if (req.method === 'OPTIONS') return send(204, {});
    if (route === 'GET /health') return send(200, { ok: true, name: "Ma's House Station", artworks: index.length, airtable: !!AIRTABLE_TOKEN, admin: isAdmin(req) });
    if (route === 'GET /catalog') return send(200, { items: catalog });
    if (route === 'POST /identify') {
      const now = Date.now();
      scans.times = scans.times.filter((t) => now - t < 60000);
      if (scans.times.length >= 40 || scans.running >= 3) throw busy('The scanner is busy. Try again in a moment.');
      scans.times.push(now); scans.running++;
      try {
        const { image } = await readBody(req, 8e6);
        if (!image) return send(400, { error: 'No photo.' });
        return send(200, match(await fingerprints(Buffer.from(image, 'base64'), { query: true }), index));
      } finally { scans.running--; }
    }
    if (url.pathname.startsWith('/admin/')) {
      if (Date.now() < wrongKeys.until) return send(429, { error: 'Too many wrong keys. Try again in 15 minutes.' });
      if (!isAdmin(req)) {
        if (++wrongKeys.count >= 8) { wrongKeys.count = 0; wrongKeys.until = Date.now() + 15 * 60000; }
        return send(401, { error: 'Admin station key needed.' });
      }
      wrongKeys.count = 0;
      if (route === 'GET /admin/printers') return send(200, { printers: await listPrinters() });
      if (route === 'POST /admin/label') return send(200, await label(await readBody(req)));
      if (route === 'POST /admin/artworks') return send(200, await addArtwork(await readBody(req)));
    }
    send(404, { error: 'Not found' });
  } catch (e) {
    send(e.status || 500, { error: String(e.message || e) });
  }
});

if (process.argv[1] && path.resolve(process.argv[1]) === path.join(here, 'station.js')) {
  console.log("Ma's House Station starting (first start downloads the image model, about 90 MB)...");
  await loadModel();
  await refresh();
  setInterval(() => refresh().catch((e) => console.warn('Catalog refresh failed:', e.message)), 60 * 60 * 1000);
  server.listen(PORT, '0.0.0.0', () => {
    const ips = Object.values(os.networkInterfaces()).flat().filter((n) => n && n.family === 'IPv4' && !n.internal).map((n) => n.address);
    console.log(`\nReady. In the app: Account > Station address:`);
    for (const ip of ips) console.log(`   http://${ip}:${PORT}`);
    console.log(`Admin station key: ${cfg.STATION_ADMIN_KEY}   (kept in server/.env)\n`);
  });
}

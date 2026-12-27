// How well does scanning cope with realistic photos?   node bench-scan.js [count]
// Builds fake "phone photos" of catalog artworks (framed, on a lit wall above a floor, next to another work,
// at an angle, with glare) and reports how often the right artwork comes first. Also checks that artworks
// held out of the index are NOT matched.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import sharp from 'sharp';
import { fingerprints, match, loadModel } from './station.js';
const N = Number(process.argv[2] || 60);
const cache = path.join(os.homedir(), '.mas-house-station', 'images');
const { items } = await (await fetch('http://localhost:8790/catalog')).json();
const arts = items.filter((i) => i.kind === 'artwork' && i.image);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const img = async (a) => {
  const f = path.join(cache, a.id + '.bin');
  if (!fs.existsSync(f)) fs.writeFileSync(f, Buffer.from(await (await fetch(a.image, { headers: { 'User-Agent': 'Mozilla/5.0' } })).arrayBuffer()));
  return fs.readFileSync(f);
};
await loadModel();
const index = [];
for (const a of arts) { try { index.push({ id: a.id, v: await fingerprints(await img(a)) }); } catch { } }
console.log('index', index.length);

async function photo(a, other, hard) {
  const W = 900, H = 1200;
  const scale = hard ? 0.3 + rnd() * 0.25 : 0.5 + rnd() * 0.2;
  let art = await sharp(await img(a)).rotate().resize(Math.round(W * scale), Math.round(H * scale), { fit: 'inside' }).toBuffer();
  if (rnd() < 0.6) art = await sharp(art).extend({ top: 26, bottom: 26, left: 26, right: 26, background: '#f4f1ea' }).extend({ top: 10, bottom: 10, left: 10, right: 10, background: rnd() < 0.5 ? '#1c1a18' : '#7a5a3a' }).toBuffer();
  const k = hard ? 0.12 : 0.05;
  art = await sharp(art).ensureAlpha().affine([[1, (rnd() - 0.5) * k], [(rnd() - 0.5) * k * 2, 1]], { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  const am = await sharp(art).metadata();
  const left = Math.round((W - am.width) / 2 + (rnd() - 0.5) * W * 0.2), top = Math.round(H * 0.42 - am.height / 2 + (rnd() - 0.5) * H * 0.1);
  const wall = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#efeae0"/><stop offset="1" stop-color="#cfc8ba"/></linearGradient><radialGradient id="r"><stop offset="0" stop-color="#fff" stop-opacity="${hard ? 0.75 : 0.4}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/><rect y="${H * 0.86}" width="${W}" height="${H * 0.14}" fill="#6b4a2e"/><rect y="${H * 0.845}" width="${W}" height="${H * 0.018}" fill="#f8f6f0"/></svg>`);
  const glare = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="r"><stop offset="0" stop-color="#fff" stop-opacity="${hard ? 0.7 : 0.35}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><ellipse cx="${left + am.width * rnd()}" cy="${top + am.height * rnd()}" rx="${am.width * 0.28}" ry="${am.height * 0.2}" fill="url(#r)"/></svg>`);
  const layers = [];
  if (other) { const o = await sharp(await img(other)).rotate().resize(Math.round(W * 0.4), Math.round(H * 0.4), { fit: 'inside' }).toBuffer(); const om = await sharp(o).metadata(); layers.push({ input: o, left: rnd() < 0.5 ? -Math.round(om.width * 0.55) : W - Math.round(om.width * 0.45), top: Math.round(H * 0.25) }); }
  layers.push({ input: art, left, top }, { input: glare, left: 0, top: 0 });
  const full = await sharp(wall).composite(layers).modulate({ brightness: hard ? 0.72 : 0.9, saturation: 0.9 }).tint(hard ? '#fff1dd' : undefined).blur(hard ? 1.1 : 0.5).jpeg({ quality: 68 }).toBuffer();
  return { full, box: { left, top, width: am.width, height: am.height }, W, H };
}
// what the app's guide frame would send: the artwork with a sloppy margin around it
async function guided(p, loose) {
  const m = () => loose ? 0.2 + rnd() * 0.3 : 0.03 + rnd() * 0.15;
  const l = Math.max(0, Math.round(p.box.left - p.box.width * m())), t = Math.max(0, Math.round(p.box.top - p.box.height * m()));
  const r = Math.min(p.W, Math.round(p.box.left + p.box.width * (1 + m()))), b = Math.min(p.H, Math.round(p.box.top + p.box.height * (1 + m())));
  return sharp(p.full).extract({ left: l, top: t, width: r - l, height: b - t }).jpeg().toBuffer();
}
const pick = arts.filter((a) => index.some((x) => x.id === a.id)).filter((_, i, all) => i % Math.max(1, Math.floor(all.length / N)) === 0).slice(0, N);
for (const hard of [false, true]) for (const mode of ['whole photo', 'guide frame', 'loose guide']) {
  let top1 = 0, top3 = 0, verdict = { match: 0, maybe: 0, none: 0 }, wrongMatch = 0; const scores = [];
  seed = 7;
  for (const [i, a] of pick.entries()) {
    const p = await photo(a, arts[(i * 37 + 11) % arts.length], hard);
    const r = match(await fingerprints(mode === 'whole photo' ? p.full : await guided(p, mode === 'loose guide'), { query: true }), index);
    if (r.matches[0].id === a.id) top1++; else if (r.result === 'match') wrongMatch++;
    if (r.matches.slice(0, 3).some((m) => m.id === a.id)) top3++;
    verdict[r.result]++; if (r.matches[0].id === a.id) scores.push(r.matches[0].score);
  }
  scores.sort((x, y) => x - y);
  console.log(`${hard ? 'HARD' : 'easy'} ${mode.padEnd(11)} first ${top1}/${pick.length}  in top 3 ${top3}/${pick.length}  says match ${verdict.match} maybe ${verdict.maybe} none ${verdict.none}  confident-but-wrong ${wrongMatch}  right scores p10 ${scores[Math.floor(scores.length * 0.1)]} median ${scores[scores.length >> 1]}`);
}
// artworks that are not in the index must not be matched
let falseMatch = 0, falseMaybe = 0; const hs = []; seed = 99;
for (const [i, a] of pick.entries()) {
  const p = await photo(a, arts[(i * 37 + 11) % arts.length], false);
  const r = match(await fingerprints(await guided(p), { query: true }), index.filter((x) => x.id !== a.id));
  if (r.result === 'match') falseMatch++; if (r.result === 'maybe') falseMaybe++; hs.push(r.matches[0].score); if (r.result === 'match') console.log('   false match', r.matches[0].score, a.artist, '|', a.title, '->', arts.find((x) => x.id === r.matches[0].id)?.artist, '|', arts.find((x) => x.id === r.matches[0].id)?.title);
}
hs.sort((a, b) => a - b);
console.log(`not in inventory (${pick.length}): wrongly "match" ${falseMatch}, "maybe" ${falseMaybe}; top scores median ${hs[hs.length >> 1]} max ${hs[hs.length - 1]}`);
process.exit(0);

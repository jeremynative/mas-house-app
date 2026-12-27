// Quick end-to-end check of a running station:  node test-station.js
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import sharp from 'sharp';
const base = 'http://localhost:8790';
const key = fs.readFileSync('.env', 'utf8').match(/STATION_ADMIN_KEY=(.+)/)[1].trim();
const post = (p, body, admin) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(admin ? { 'x-station-key': key } : {}) }, body: JSON.stringify(body) }).then((r) => r.json());
const { items } = await (await fetch(base + '/catalog')).json();
const arts = items.filter((i) => i.kind === 'artwork' && i.image).slice(0, 12);
let right = 0;
for (const a of arts) {
  const img = Buffer.from(await (await fetch(a.image, { headers: { 'User-Agent': 'Mozilla/5.0' } })).arrayBuffer());
  const art = await sharp(img).resize(300, 380, { fit: 'inside' }).rotate(3, { background: '#e4e0d6' }).toBuffer();
  const photo = await sharp({ create: { width: 480, height: 640, channels: 3, background: '#e4e0d6' } })
    .composite([{ input: art }]).modulate({ brightness: 0.85 }).jpeg().toBuffer();
  const r = await post('/identify', { image: photo.toString('base64') });
  if (r.matches[0].id === a.id) right++;
  console.log(r.result.padEnd(6), r.matches[0].score, r.matches[0].id === a.id ? 'right' : 'WRONG', '-', a.title);
}
console.log(`${right}/${arts.length} right`);
const plain = await sharp({ create: { width: 480, height: 640, channels: 3, background: '#e4e0d6' } }).jpeg().toBuffer();
console.log('blank wall ->', (await post('/identify', { image: plain.toString('base64') })).result);
const logo = await sharp('../assets/logo.png').flatten({ background: '#fff' }).jpeg().toBuffer();
const lr = await post('/identify', { image: logo.toString('base64') });
console.log('logo (not in catalog) ->', lr.result, lr.matches[0].score);
console.log('no key ->', JSON.stringify(await post('/admin/label', {})));
console.log('printers:', (await (await fetch(base + '/admin/printers', { headers: { 'x-station-key': key } })).json()).printers.join(' | '));
for (const [w, h] of [[2, 1], [4, 6], [3, 2]]) {
  const r = await post('/admin/label', { widthIn: w, heightIn: h, lines: ['Yooyeon Nam', 'Eyes of the Forest, 2026', 'Acrylic on wood panel', '11 x 14 inches', 'Inventory Number: 546'] }, true);
  const f = path.join(os.tmpdir(), `mh-label-${w}x${h}.png`); fs.writeFileSync(f, Buffer.from(r.preview || '', 'base64'));
  console.log('label preview', `${w}x${h}`, r.error || f);
}
console.log('add without Airtable ->', JSON.stringify(await post('/admin/artworks', { title: 't', artist: 'a' }, true)));

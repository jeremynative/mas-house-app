// Writes audio/scripts.json: for every artwork, the exact words the Listen button reads.
//   node scripts/build-audio-scripts.mjs
import fs from 'node:fs';
const items = JSON.parse(fs.readFileSync(new URL('../src/data/catalog.json', import.meta.url))).items.filter((a) => a.kind === 'artwork');
// Not for reading aloud: literal \\n left in site text, web addresses, and a stray trailing 'hi'.
const clean = (t) => String(t || '').replace(/\\n/g, ' ').replace(/<?https?:\/\/\S+>?/g, ' ').replace(/\s+/g, ' ').replace(/([.!?]) hi$/, '$1').trim();
const out = items.map((a) => ({
  id: a.id, inv: a.inv || '', title: a.title, artist: a.artist || '',
  text: [clean(a.title) + (a.artist ? ', by ' + clean(a.artist) : '') + '.', a.year ? clean(a.year) + '.' : '',
    a.medium ? clean(a.medium).replace(/\.$/, '') + '.' : '', clean(a.story)].filter(Boolean).join(' '),
}));
fs.writeFileSync(new URL('../audio/scripts.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(out.length, 'scripts');

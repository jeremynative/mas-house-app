// Writes audio/scripts.json: for every artwork, the exact words the Listen button reads.
//   node scripts/build-audio-scripts.mjs
import fs from 'node:fs';
const items = JSON.parse(fs.readFileSync(new URL('../src/data/catalog.json', import.meta.url))).items.filter((a) => a.kind === 'artwork');
// Not for reading aloud: literal \\n left in site text, web addresses, and a stray trailing 'hi'.
const clean = (t) => String(t || '').replace(/\\n/g, ' ').replace(/<?https?:\/\/\S+>?/g, ' ').replace(/\s+/g, ' ').replace(/([.!?]) hi$/, '$1').trim();
const out = items.map((a) => ({
  id: a.id, inv: a.inv || '', title: a.title, artist: a.artist || '',
  text: [clean(a.title) + (a.artist ? ', by ' + clean(a.artist) : '') + '.', a.year ? clean(a.year) + '.' : '',
    a.medium && !/^artwork for sale$/i.test(clean(a.medium)) ? clean(a.medium).replace(/\.$/, '') + '.' : '', clean(a.story)].filter(Boolean).join(' '),
}));
// Jeremy's own works are read in the first person (audio only; the app's text stays third person).
const mine = JSON.parse(fs.readFileSync(new URL('../audio/first-person.json', import.meta.url)));
for (const e of out) if (mine[e.id]) e.text = mine[e.id];
fs.writeFileSync(new URL('../audio/scripts.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(out.length, 'scripts');

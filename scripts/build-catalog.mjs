// Refreshes the catalog snapshot the app ships with (used when the phone is offline).
// Run:  npm run catalog
import fs from 'node:fs';
import path from 'node:path';
import { loadStoreCatalog } from '../server/catalog.js';

const items = await loadStoreCatalog();
items.sort((a, b) => (Number(b.inv) || 0) - (Number(a.inv) || 0));
const out = path.resolve(import.meta.dirname, '../src/data');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'catalog.json'), JSON.stringify({ built: new Date().toISOString(), items }));
console.log(`${items.length} items, ${items.filter((i) => i.kind === 'artwork').length} artworks, ${items.filter((i) => i.inv).length} with inventory numbers`);

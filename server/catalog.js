// Loads the artwork catalog.
//  - Public store feed of mashouse.studio (filled from the Ma's House Airtable; SKU = inventory number).
//  - With AIRTABLE_TOKEN set, also every other record of the Airtable "Artwork Inventory" table,
//    so works that are not in the store (collection, loans) can be looked up and scanned too.

const SITE = 'https://www.mashouse.studio/wp-json';
const UA = { 'User-Agent': 'Mozilla/5.0 (Ma\'s House app catalog)' };
export const AIRTABLE_BASE = 'appJfyLqeuXijLxi9';
export const ARTWORK_TABLE = 'tblimsBpJNUsh846e';

const decode = (s) =>
  String(s).replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const text = (html) =>
  decode(String(html).replace(/<\/(p|div|h\d|li)>/g, '\n').replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, ''))
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim();

async function getJson(url, headers = UA) {
  const r = await fetch(url, { headers });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
}

function pickImage(img) {
  // Prefer an uncropped version around 768 px wide.
  const options = String(img.srcset || '').split(',').map((s) => s.trim().split(' '))
    .map(([u, w]) => ({ u, w: parseInt(w) })).filter((o) => o.u && o.w).sort((a, b) => a.w - b.w);
  return (options.find((o) => o.w >= 700) || options[options.length - 1] || { u: img.src }).u;
}

const field = (html, label) => {
  const m = html.match(new RegExp(`<strong>${label}:?</strong>\\s*([^<]*)<`, 'i'));
  return m ? decode(m[1]).trim() : '';
};
const stripTitle = (m, t) => (m.toLowerCase().startsWith(t.toLowerCase() + ',') ? m.slice(t.length + 1).trim() : m);

export async function loadStoreCatalog() {
  const products = [];
  for (let page = 1; ; page++) {
    const batch = await getJson(`${SITE}/wc/store/v1/products?per_page=100&page=${page}`);
    products.push(...batch);
    if (batch.length < 100) break;
  }
  const extra = new Map();
  for (const it of (await getJson(`${SITE}/ma-artwork-sync/v1/store-catalog`)).items) extra.set(it.id, it);

  return products.map((p) => {
    const ex = extra.get(p.id) || {};
    const html = p.description || '';
    const isArt = (p.categories || []).some((c) => /artwork/.test(c.slug));
    const img = p.images?.[0];
    const about = html.match(/<a href="([^"]+)">About ([^<]+)<\/a>/);
    const portrait = html.match(/ma-artist-profile__portrait[^]*?<img[^>]*src="([^"]+)"/);
    const name = decode(p.name).replace(/,\s*\d{4}$/, '').replace(/\s+by\s+.+$/i, '');
    const title = field(html, 'Title') || name;
    return {
      id: String(p.id),
      inv: /^\d+$/.test(p.sku) ? p.sku : '',
      kind: isArt ? 'artwork' : 'merch',
      title,
      artist: ex.artist || (about ? decode(about[2]) : ''),
      artistUrl: about?.[1] || '',
      artistPortrait: portrait?.[1] || '',
      year: field(html, 'Year'),
      medium: stripTitle(field(html, 'Medium/Material') || ex.medium || '', title),
      size: field(html, 'Size'),
      story: text(html.split(/<h3>\s*Artwork Details/i)[0].split(/<section/i)[0]),
      price: p.prices?.price ? Number(p.prices.price) / 100 : null,
      inStock: !!p.is_in_stock,
      url: p.permalink,
      image: img ? pickImage(img) : '',
      thumb: img?.thumbnail || '',
      category: ex.category_label || (isArt ? 'Artwork' : 'Merch'),
      source: 'store',
    };
  });
}

// Public-safe fields only. Sale, payment, client and internal-note fields are never read.
const AT_FIELDS = ['Artwork Title', 'Inventory Number', 'Year', 'Name (from Artist Name)', 'Available',
  'Jpeg Image', 'Neat Dimensions', 'Material', 'Artwork Description', 'Shop URL'];

export async function loadAirtableCatalog(token) {
  const headers = { Authorization: `Bearer ${token}` };
  const out = [];
  let offset = '';
  do {
    const qs = AT_FIELDS.map((f) => `fields[]=${encodeURIComponent(f)}`).join('&');
    const page = await getJson(
      `https://api.airtable.com/v0/${AIRTABLE_BASE}/${ARTWORK_TABLE}?pageSize=100&${qs}${offset ? `&offset=${offset}` : ''}`, headers);
    for (const r of page.records) {
      const f = r.fields;
      const img = f['Jpeg Image']?.[0];
      if (!f['Artwork Title'] || !img) continue;
      out.push({
        id: r.id,
        inv: f['Inventory Number'] != null ? String(f['Inventory Number']) : '',
        kind: 'artwork',
        title: String(f['Artwork Title']).trim(),
        artist: (f['Name (from Artist Name)'] || []).join(', '),
        artistUrl: '', artistPortrait: '',
        year: f['Year'] || '',
        medium: f['Material'] || '',
        size: f['Neat Dimensions'] || '',
        story: text(String(f['Artwork Description'] || '').replace(/[*_#>]/g, '')),
        price: null, inStock: false,
        status: f['Available'] || '',
        url: f['Shop URL'] || '',
        // Airtable image links expire after a few hours; the station re-reads them on its hourly refresh.
        image: img.thumbnails?.large?.url || img.url,
        thumb: img.thumbnails?.large?.url || img.url,
        category: 'Artwork',
        source: 'airtable',
      });
    }
    offset = page.offset || '';
  } while (offset);
  return out;
}

export async function loadCatalog(token) {
  const store = await loadStoreCatalog();
  if (!token) return store;
  const have = new Set(store.map((i) => i.inv).filter(Boolean));
  const rest = (await loadAirtableCatalog(token)).filter((i) => !i.inv || !have.has(i.inv));
  return [...store, ...rest];
}

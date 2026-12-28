// Artists, shows and news, read live from the public mashouse.studio feeds.
import { useEffect, useState } from 'react';
import type { Artist } from './types';

const BASE = 'https://www.mashouse.studio/wp-json';
const cache = new Map<string, any>();

export const decode = (s: string) =>
  String(s ?? '').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&hellip;/g, '\u2026');
export const plain = (html: string) =>
  decode(String(html ?? '').replace(/<(script|style|figure)[^]*?<\/\1>/g, '').replace(/<\/(p|div|h\d|li)>/g, '\n')
    .replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '')).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim();

async function get(path: string) {
  if (cache.has(path)) return cache.get(path);
  const r = await fetch(BASE + path);
  if (!r.ok) throw new Error(String(r.status));
  const j = await r.json();
  cache.set(path, j);
  return j;
}

export function useFeed<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setError('');
    load().then((d) => live && setData(d)).catch(() => live && setError('Could not load this right now. Check your connection.'));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { data, error };
}

const image = (p: any, small = false) => {
  const m = p._embedded?.['wp:featuredmedia']?.[0];
  const z = m?.media_details?.sizes || {};
  return (small && z.medium?.source_url) || z.medium_large?.source_url || z.medium?.source_url || m?.source_url || '';
};
const POST_FIELDS = '_embed=wp:featuredmedia&_fields=id,slug,link,date,modified,title,excerpt,_links,_embedded';
// Names compared without accents, capitals or punctuation, so one artist entered twice shows once.
export const sameName = (n: string) => String(n ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export async function loadArtists(): Promise<Artist[]> {
  const pages = await Promise.all([1, 2, 3].map((n) =>
    get(`/wp/v2/posts?categories=2869&per_page=100&page=${n}&${POST_FIELDS}`).catch(() => [])));
  // mashouse.studio has a few artists on two pages; keep the page changed most recently.
  const newest = new Map<string, any>();
  for (const p of pages.flat() as any[]) {
    const k = sameName(decode(p.title.rendered).split(/\s+[\u2013\u2014-]\s+/)[0]);
    const had = newest.get(k);
    if (!had || String(p.modified) > String(had.modified)) newest.set(k, p);
  }
  return [...newest.values()].map((p: any) => {
    const [name, label] = decode(p.title.rendered).split(/\s+[\u2013\u2014-]\s+/);
    return { slug: p.slug, name, label: label || '', image: image(p, true), link: p.link, excerpt: plain(p.excerpt.rendered) };
  }).sort((a: Artist, b: Artist) => a.name.localeCompare(b.name));
}

export async function loadArtistPage(slug: string): Promise<{ name: string; label: string; image: string; link: string; text: string; statement: string; facts: [string, string][]; website: string; instagram: string } | null> {
  const [p] = await get(`/wp/v2/posts?slug=${encodeURIComponent(slug)}&_embed=wp:featuredmedia&_fields=id,slug,link,title,content,_links,_embedded`);
  if (!p) return null;
  const [name, label] = decode(p.title.rendered).split(/\s+[\u2013\u2014-]\s+/);
  // Artist pages keep the portrait, biography and (when there is one) statement in named sections.
  const html: string = p.content.rendered;
  const part = (name: string) => html.match(new RegExp('<section class="ma-artist-page__' + name + '"[^>]*>([^]*?)</section>'))?.[1] || '';
  const portrait = html.match(/ma-artist-page__portrait[^>]*>\s*<img[^>]*\ssrc="([^"]+)"/)?.[1] || '';
  const sectioned = html.includes('ma-artist-page__');
  // Facts are a list of 'Label: value' lines. Website and Instagram are left to the buttons above.
  const facts = [...part('facts').matchAll(/<li>\s*<strong>([^<]*)<\/strong>([^]*?)<\/li>/g)]
    .map((m) => [decode(m[1]).replace(/:\s*$/, '').trim(), plain(m[2])] as [string, string]).filter(([k, v]) => k && v && !/^(website|instagram)$/i.test(k));
  // <br> inside a biography is a paragraph break.
  const prose = (h: string) => plain(h.replace(/<br\s*\/?>/g, '</p><p>'));
  return { name, label: label || '', image: portrait || image(p), link: p.link, text: sectioned ? prose(part('bio')) : plain(html), statement: prose(part('statement')), facts,
    website: part('facts').match(/Website:<\/strong>\s*<a href="([^"]+)"/)?.[1] || '', instagram: part('facts').match(/Instagram:<\/strong>\s*<a href="([^"]+)"/)?.[1] || '' };
}

export type NewsItem = { id: number; title: string; date: string; link: string; image: string; excerpt: string };
export async function loadNews(): Promise<NewsItem[]> {
  const posts = await get(`/wp/v2/posts?categories=226&per_page=30&${POST_FIELDS}`);
  return posts.map((p: any) => ({ id: p.id, title: decode(p.title.rendered), date: p.date, link: p.link, image: image(p, true), excerpt: plain(p.excerpt.rendered) }));
}

export type EventItem = { id: number; title: string; start: string; end: string; link: string; image: string; text: string; exhibit: boolean; allDay: boolean };
const toEvent = (e: any): EventItem => ({
  id: e.id, title: decode(e.title), start: e.start_date, end: e.end_date, link: e.url, image: e.image?.sizes?.medium_large?.url || e.image?.url || '',
  text: plain(e.excerpt || e.description || ''), exhibit: (e.categories || []).some((c: any) => c.slug === 'exhibit'), allDay: !!e.all_day,
});
export async function loadUpcoming(): Promise<EventItem[]> {
  return ((await get('/tribe/events/v1/events?per_page=30')).events || []).map(toEvent);
}
export async function loadExhibitions(): Promise<EventItem[]> {
  const r = await get('/tribe/events/v1/events?per_page=50&categories=exhibit&start_date=2020-01-01');
  return (r.events || []).map(toEvent).sort((a: EventItem, b: EventItem) => b.start.localeCompare(a.start));
}

export const niceDate = (s: string, withTime = false) => {
  const d = new Date(s.replace(' ', 'T'));
  if (isNaN(+d)) return s;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) +
    (withTime ? ', ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '');
};

// A page of mashouse.studio (for example 'about'), read live so the app always shows the site's current words.
export async function loadSitePage(slug: string): Promise<{ title: string; link: string; image: string; imageAlt: string; text: string } | null> {
  const [p] = await get(`/wp/v2/pages?slug=${encodeURIComponent(slug)}&_embed=wp:featuredmedia&_fields=id,slug,link,title,content,_links,_embedded`);
  if (!p) return null;
  const top = p._embedded?.['wp:featuredmedia']?.[0];
  const html: string = p.content.rendered;
  const img = html.match(/<img[^>]*>/)?.[0] || '';
  return {
    title: decode(p.title.rendered), link: p.link,
    image: top?.source_url || img.match(/\ssrc="([^"]+)"/)?.[1] || '', imageAlt: decode(top?.alt_text || img.match(/\salt="([^"]*)"/)?.[1] || ''),
    text: plain(html.replace(/<figcaption[^]*?<\/figcaption>/g, '')),
  };
}

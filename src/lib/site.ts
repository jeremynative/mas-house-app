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
const POST_FIELDS = '_embed=wp:featuredmedia&_fields=id,slug,link,date,title,excerpt,_links,_embedded';

export async function loadArtists(): Promise<Artist[]> {
  const pages = await Promise.all([1, 2, 3].map((n) =>
    get(`/wp/v2/posts?categories=2869&per_page=100&page=${n}&${POST_FIELDS}`).catch(() => [])));
  return pages.flat().map((p: any) => {
    const [name, label] = decode(p.title.rendered).split(/\s+[\u2013\u2014-]\s+/);
    return { slug: p.slug, name, label: label || '', image: image(p, true), link: p.link, excerpt: plain(p.excerpt.rendered) };
  }).sort((a: Artist, b: Artist) => a.name.localeCompare(b.name));
}

export async function loadArtistPage(slug: string): Promise<{ name: string; label: string; image: string; link: string; text: string } | null> {
  const [p] = await get(`/wp/v2/posts?slug=${encodeURIComponent(slug)}&_embed=wp:featuredmedia&_fields=id,slug,link,title,content,_links,_embedded`);
  if (!p) return null;
  const [name, label] = decode(p.title.rendered).split(/\s+[\u2013\u2014-]\s+/);
  return { name, label: label || '', image: image(p), link: p.link, text: plain(p.content.rendered) };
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

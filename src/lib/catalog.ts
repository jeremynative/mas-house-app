// The artwork catalog: the snapshot shipped with the app, replaced by the station's
// live copy (which also holds Airtable-only works) whenever the station is reachable.
import { useEffect, useSyncExternalStore } from 'react';
import snapshot from '../data/catalog.json';
import { station } from './station';
import { stationAddress, useStore } from './store';
import type { Artwork } from './types';

let items: Artwork[] = (snapshot as any).items;
const listeners = new Set<() => void>();
let loadedFrom = '';

export function useCatalog(): Artwork[] {
  const url = useStore(stationAddress);
  useEffect(() => {
    if (!url || loadedFrom === url) return;
    loadedFrom = url;
    station.catalog().then((r) => { if (r.items?.length) { items = r.items; listeners.forEach((l) => l()); } })
      .catch(() => { loadedFrom = ''; });
  }, [url]);
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => items, () => items);
}

export const findArtwork = (list: Artwork[], id: string) => list.find((a) => a.id === String(id));
export const money = (n: number | null) => (n == null ? '' : '$' + n.toLocaleString('en-US', { maximumFractionDigits: 2 }));
export const forSale = (a: Artwork) => a.inStock && a.price != null && a.price > 0;
export const artistSlugOf = (a: Artwork) => (a.artistUrl || '').replace(/\/+$/, '').split('/').pop() || '';

// Lower case without accents, so "elan" finds "Élan".
export const fold = (t: string) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function search(list: Artwork[], q: string): Artwork[] {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  if (words.length === 1 && /^\d+$/.test(words[0])) {
    const exact = list.filter((a) => a.inv === words[0]);
    if (exact.length) return exact;
  }
  return list.filter((a) => {
    const hay = fold(`${a.title} ${a.artist} ${a.medium} ${a.year} ${a.inv} ${a.story}`); 
    return words.every((w) => hay.includes(w));
  });
}

export function labelLines(a: Artwork, withPrice: boolean): string[] {
  return [
    a.artist, [a.title, a.year].filter(Boolean).join(', '), a.medium, a.size,
    a.inv ? `Inventory Number: ${a.inv}` : '', withPrice && forSale(a) ? money(a.price) : '',
  ].filter(Boolean);
}

// Suggestions shown under the search box while typing: artists first, then titles, then materials.
export type Suggestion = { kind: 'artist' | 'artwork' | 'material'; text: string; sub: string; id?: string };
export function suggest(list: Artwork[], q: string, max = 7): Suggestion[] {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  // Every typed word must start a word of the candidate; candidates that start with the first word come first.
  const rank = (text: string) => {
    const parts = fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    if (!words.every((w) => parts.some((p) => p.startsWith(w)))) return -1;
    return fold(text).startsWith(words[0]) ? 0 : 1;
  };
  const pick = (found: Map<string, Suggestion & { r: number }>, n: number) =>
    [...found.values()].sort((a, b) => a.r - b.r || a.text.localeCompare(b.text)).slice(0, n);
  const artists = new Map<string, Suggestion & { r: number; n: number }>();
  const titles = new Map<string, Suggestion & { r: number }>();
  const materials = new Map<string, Suggestion & { r: number; n: number }>();
  for (const a of list) {
    if (a.artist) {
      const r = rank(a.artist), k = fold(a.artist);
      if (r >= 0) { const e = artists.get(k) || { kind: 'artist' as const, text: a.artist, sub: '', r, n: 0 }; e.n++; e.sub = e.n === 1 ? 'Artist · 1 artwork' : `Artist · ${e.n} artworks`; artists.set(k, e); }
    }
    if (a.title) {
      const r = rank(a.title);
      if (r >= 0 && !titles.has(a.id)) titles.set(a.id, { kind: 'artwork', text: a.title, sub: [a.artist, a.inv && `No. ${a.inv}`].filter(Boolean).join(' · '), id: a.id, r });
    }
    for (const m of (a.medium || '').split(/,|;|\band\b|\bon\b|\bwith\b/i).map((x) => x.trim()).filter((x) => x.length > 2 && x.length < 40)) {
      const r = rank(m), k = m.toLowerCase();
      if (r >= 0) { const e = materials.get(k) || { kind: 'material' as const, text: k, sub: '', r, n: 0 }; e.n++; e.sub = e.n === 1 ? 'Material · 1 artwork' : `Material · ${e.n} artworks`; materials.set(k, e); }
    }
  }
  const out = [...pick(artists, 3), ...pick(titles, 4), ...pick(materials, 2)].slice(0, max);
  return out.map(({ kind, text, sub, id }) => ({ kind, text, sub, id }));
}

// Ways to order the Art tab. Inventory numbers go up as works are added, so the highest number is the newest arrival.
export const SORTS = [
  ['added', 'Newest added'], ['title', 'Title A–Z'], ['artist', 'Artist A–Z'], ['newest', 'Newest made'], ['oldest', 'Oldest made'],
  ['low', 'Price low to high'],
] as const;
export type SortKey = (typeof SORTS)[number][0];
const yearOf = (a: Artwork) => Number(String(a.year || '').match(/\d{4}/)?.[0] || 0);
export function sortArtworks(list: Artwork[], by: SortKey): Artwork[] {
  const text = (x: string, y: string) => fold(x).localeCompare(fold(y));
  const out = [...list];
  if (by === 'added') out.sort((a, b) => Number(b.inv || 0) - Number(a.inv || 0));
  if (by === 'title') out.sort((a, b) => text(a.title, b.title));
  if (by === 'artist') out.sort((a, b) => text(a.artist || '\uffff', b.artist || '\uffff') || text(a.title, b.title));
  // Works with no year go last either way.
  if (by === 'newest') out.sort((a, b) => yearOf(b) - yearOf(a) || Number(b.inv || 0) - Number(a.inv || 0));
  if (by === 'oldest') out.sort((a, b) => (yearOf(a) || 9999) - (yearOf(b) || 9999) || Number(a.inv || 0) - Number(b.inv || 0));
  if (by === 'low') out.sort((a, b) => (forSale(a) ? a.price! : Infinity) - (forSale(b) ? b.price! : Infinity));
  return out;
}

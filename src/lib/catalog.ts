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

export function search(list: Artwork[], q: string): Artwork[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  if (words.length === 1 && /^\d+$/.test(words[0])) {
    const exact = list.filter((a) => a.inv === words[0]);
    if (exact.length) return exact;
  }
  return list.filter((a) => {
    const hay = `${a.title} ${a.artist} ${a.medium} ${a.year} ${a.inv} ${a.story}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

export function labelLines(a: Artwork, withPrice: boolean): string[] {
  return [
    a.artist, [a.title, a.year].filter(Boolean).join(', '), a.medium, a.size,
    a.inv ? `Inventory Number: ${a.inv}` : '', withPrice && forSale(a) ? money(a.price) : '',
  ].filter(Boolean);
}

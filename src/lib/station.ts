// Talks to the Ma's House Station (server/station.js) on the house network.
import { getState, stationAddress } from './store';
import type { Artwork } from './types';

async function call(path: string, body?: unknown, timeoutMs = 30000) {
  const { stationKey } = getState();
  const stationUrl = stationAddress(getState());
  if (!stationUrl) throw new Error('Scanning is not switched on yet.');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(stationUrl + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'content-type': 'application/json', ...(stationKey ? { 'x-station-key': stationKey } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: ctl.signal,
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || `Station error ${r.status}`);
    return j;
  } catch (e: any) {
    if (e?.name === 'AbortError' || /network|fetch/i.test(String(e?.message))) {
      throw new Error('Could not reach Ma’s House. Scanning works when your phone is on the Ma’s House Wi-Fi.');
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export type ScanResult = { result: 'match' | 'maybe' | 'none'; matches: { id: string; score: number }[] };
export const station = {
  health: (): Promise<{ ok: boolean; artworks: number; airtable: boolean; admin: boolean }> => call('/health', undefined, 6000),
  catalog: (): Promise<{ items: Artwork[] }> => call('/catalog', undefined, 15000),
  identify: (image: string): Promise<ScanResult> => call('/identify', { image }),
  printers: (): Promise<{ printers: string[] }> => call('/admin/printers'),
  label: (b: { lines: string[]; widthIn: number; heightIn: number; printer?: string; print?: boolean }): Promise<{ printed: boolean; preview: string }> =>
    call('/admin/label', b, 70000),
  addArtwork: (b: Record<string, unknown>): Promise<{ recordId: string; inventoryNumber: number | null; airtableUrl: string }> =>
    call('/admin/artworks', b, 60000),
};

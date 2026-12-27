// Talks to the Ma's House Station (server/station.js) on the house network.
import { getState, stationAddress } from './store';
import type { Artwork } from './types';

let lastGood = '';   // the address that answered most recently, tried first next time

// An admin may have typed the house-network address on their own device; everyone also gets the shared
// address. Try them in turn, so the same phone works on the house Wi-Fi and on cell signal.
async function call(path: string, body?: unknown, timeoutMs = 30000) {
  const st = getState();
  const all = [stationAddress(st), st.stationShared].filter((u, i, a) => u && a.indexOf(u) === i);
  if (!all.length) throw new Error('Scanning is not switched on yet.');
  const order = all.includes(lastGood) ? [lastGood, ...all.filter((u) => u !== lastGood)] : all;
  let failure: unknown;
  for (const [i, url] of order.entries()) {
    try {
      const out = await callOne(url, path, body, url === lastGood || i === order.length - 1 ? timeoutMs : Math.min(timeoutMs, 6000));
      lastGood = url;
      return out;
    } catch (e: any) {
      failure = e;
      if (!e?.unreachable) throw e;
    }
  }
  throw failure;
}

async function callOne(stationUrl: string, path: string, body: unknown, timeoutMs: number) {
  const { stationKey } = getState();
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
      throw Object.assign(new Error('Could not reach the scanner at Ma’s House. Check your connection and try again.'), { unreachable: true });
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

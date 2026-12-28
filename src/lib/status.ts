// Where an artwork stands (Airtable's "Available" column), keyed by inventory number.
// data/status.json in the repository is a snapshot of Airtable; the app reads the newest copy from GitHub
// and falls back to the copy built into the app. When the station has an Airtable token, artwork.status wins.
import { useEffect, useState } from 'react';
import bundled from '../../data/status.json';
import type { Artwork } from './types';

const URL = 'https://raw.githubusercontent.com/jeremynative/mas-house-app/main/data/status.json';
let table: Record<string, string> = (bundled as any).status || {};
let asked: Promise<void> | null = null;

// Airtable's own terms, in sentence case. Office-only terms are not shown.
const WORDS: Record<string, string> = {
  'available': 'Available',
  'available / on lend': 'Available, on loan',
  'in collection': 'In a collection',
  'on view': 'On view',
  'no longer on view': 'No longer on view',
  'no longer on loan': 'No longer on loan',
  'not for sale': 'Not for sale',
  "ma's house collection": 'Ma’s House Collection',
};

export function useStatus(a?: Artwork): string {
  const [, redraw] = useState(0);
  useEffect(() => {
    asked ||= fetch(URL).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j?.status) table = j.status; }).catch(() => {});
    asked.then(() => redraw((n) => n + 1));
  }, []);
  const raw = (a?.status || (a?.inv ? table[a.inv] : '') || '').replace(/\s+/g, ' ').trim().toLowerCase();
  return WORDS[raw] || '';
}

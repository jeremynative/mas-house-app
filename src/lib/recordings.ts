// Recorded audio for the Listen button, kept on the "audio" branch of the app's GitHub repository.
// index.json there lists the artwork ids that have a recording; anything else is read by the phone's own voice.
import { useEffect, useState } from 'react';

const INDEX = 'https://raw.githubusercontent.com/jeremynative/mas-house-app/audio/index.json';
const FILE = (id: string) => `https://cdn.jsdelivr.net/gh/jeremynative/mas-house-app@audio/${id}.mp3`;
let ids: Set<string> | null = null;
let loading: Promise<Set<string>> | null = null;

const load = () => (loading ??= fetch(INDEX).then((r) => (r.ok ? r.json() : { ids: [] }))
  .then((j) => (ids = new Set((j.ids || []).map(String)))).catch(() => { loading = null; return new Set<string>(); }));

/** The recording's address for this artwork, or '' when there is none (or it is not known yet). */
export function useRecording(id: string): string {
  const [has, setHas] = useState(!!ids?.has(id));
  useEffect(() => { let live = true; load().then((s) => live && setHas(s.has(id))); return () => { live = false; }; }, [id]);
  return has ? FILE(id) : '';
}

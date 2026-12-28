// Rough recordings artists make about their own artworks. They are private: only the artist and
// Ma's House admins can hear them. An admin edits a take and publishes the finished version separately.
import { Platform } from 'react-native';
import { supabase } from './supabase';

export type Take = { id: string; artworkId: string; title: string; artistSlug: string; by: string; path: string; seconds: number; status: 'new' | 'done'; at: number };
const BUCKET = 'takes';
const row = (r: any): Take => ({ id: String(r.id), artworkId: r.artwork_id, title: r.artwork_title || '', artistSlug: r.artist_slug || '', by: r.author_name || '',
  path: r.path, seconds: r.seconds || 0, status: r.status, at: Date.parse(r.created_at) });

/** Uploads a finished recording and leaves a note for the admins. */
export async function sendTake(t: { uri: string; artworkId: string; title: string; artistSlug: string; by: string; seconds: number }) {
  if (!supabase) throw new Error('Sign in to send a recording.');
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error('Sign in to send a recording.');
  const web = Platform.OS === 'web';
  const bytes = await (await fetch(t.uri)).arrayBuffer();
  if (!bytes.byteLength) throw new Error('The recording is empty. Try again.');
  const path = `${u.user.id}/${t.artworkId}-${Date.now()}.${web ? 'webm' : 'm4a'}`;
  const up = await supabase.storage.from(BUCKET).upload(path, bytes, { contentType: web ? 'audio/webm' : 'audio/mp4' });
  if (up.error) throw new Error(up.error.message);
  const ins = await supabase.from('artwork_takes').insert({ artwork_id: t.artworkId, artwork_title: t.title, artist_slug: t.artistSlug,
    author: u.user.id, author_name: t.by, path, seconds: Math.round(t.seconds) });
  if (ins.error) throw new Error(ins.error.message);
}

/** The takes this person may see: their own, or everyone's for an admin. */
export async function listTakes(): Promise<Take[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from('artwork_takes').select('*').order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data || []).map(row);
}

/** A short-lived private address to play one take. */
export async function takeUrl(path: string): Promise<string> {
  const { data, error } = await supabase!.storage.from(BUCKET).createSignedUrl(path, 3600);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

export async function markTake(id: string, status: 'new' | 'done') {
  const { error } = await supabase!.from('artwork_takes').update({ status }).eq('id', id);
  if (error) throw new Error(error.message);
}

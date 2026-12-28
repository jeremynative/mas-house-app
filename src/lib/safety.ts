// Chat safety and account removal, which the app stores require:
// report a message, hide a person's messages on this device, admins remove messages, and delete your own account.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { supabase } from './supabase';

const KEY = 'mashouse.hidden-people';
let hidden = new Set<string>();
let loaded = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((f) => f());
const ready = AsyncStorage.getItem(KEY).then((v) => { hidden = new Set(v ? JSON.parse(v) : []); loaded = true; tell(); }).catch(() => { loaded = true; });

/** Ids of people whose messages this device hides. */
export function useHidden(): Set<string> {
  const [, bump] = useState(0);
  useEffect(() => { const f = () => bump((n) => n + 1); listeners.add(f); if (!loaded) ready.then(f); return () => { listeners.delete(f); }; }, []);
  return hidden;
}
export function setHidden(personId: string, on: boolean) {
  hidden = new Set(hidden); if (on) hidden.add(personId); else hidden.delete(personId);
  AsyncStorage.setItem(KEY, JSON.stringify([...hidden])).catch(() => {});
  tell();
}

export async function reportMessage(messageId: string, reason = '') {
  if (!supabase) throw new Error('Sign in to report a message.');
  const { error } = await supabase.from('message_reports').insert({ message_id: Number(messageId), reason });
  if (error && error.code !== '23505') throw new Error(error.message); // 23505: this person already reported it
}
/** Admin: message ids that have been reported, with how many reports each. */
export async function reportedMessages(): Promise<Record<string, number>> {
  if (!supabase) return {};
  const { data, error } = await supabase.from('message_reports').select('message_id');
  if (error) throw new Error(error.message);
  const out: Record<string, number> = {};
  for (const r of data || []) out[String(r.message_id)] = (out[String(r.message_id)] || 0) + 1;
  return out;
}
export async function removeMessage(messageId: string) {
  const { error } = await supabase!.from('messages').delete().eq('id', Number(messageId));
  if (error) throw new Error(error.message);
}
/** Deletes the signed-in person's account, their messages, submissions and recordings list. Cannot be undone. */
export async function deleteMyAccount() {
  if (!supabase) throw new Error('Not signed in.');
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw new Error(error.message);
  await supabase.auth.signOut().catch(() => {});
}

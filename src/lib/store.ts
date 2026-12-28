// App data: sign-in, chat, studio visits, artist page edits and submissions.
// Two modes, same functions:
//   hosted  - Supabase is configured (src/lib/supabase.ts): everything is shared between people and devices.
//   preview - no backend: everything stays on this device, sign-in has no password.
// The station address, station key and "last read" marks always stay on the device.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';
import { supabase } from './supabase';
import type { Channel, Message, Person, Profile, Role, Session, Submission } from './types';

export const hosted = !!supabase;
const db = supabase!;

type State = {
  ready: boolean;
  session: Session | null;
  stationUrl: string;
  stationKey: string;
  onView: string[];        // artwork ids marked as on view at the house
  stationShared: string;   // the house station address every app picks up by itself (hosted mode)
  channels: Channel[];
  messages: Message[];
  profiles: Record<string, Profile>;
  submissions: Submission[];
  lastRead: Record<string, number>;
  asArtist: boolean;        // an admin who is also an artist: true while they act as their artist self
  people: Person[];
  error: string;
};

const seedChannels: Channel[] = [
  { id: 'general', name: 'general', kind: 'channel', about: 'Everyone at Ma\u2019s House' },
  { id: 'opportunities', name: 'opportunities', kind: 'channel', about: 'Open calls, grants and shows worth sharing' },
  { id: 'alumni', name: 'alumni', kind: 'channel', about: 'Resident alumni only', roles: ['alumni', 'admin'] },
  { id: 'house-team', name: 'house-team', kind: 'channel', about: 'Staff and volunteers', roles: ['admin'] },
];

let state: State = {
  ready: false, session: null, stationUrl: '', stationKey: '', stationShared: '', onView: [], channels: hosted ? [] : seedChannels,
  messages: [], profiles: {}, submissions: [], lastRead: {}, asArtist: false, people: [], error: '',
};
const KEY = 'mashouse.v1';
const listeners = new Set<() => void>();

function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
  const { ready, people, error, ...all } = state;
  const save = hosted ? { stationUrl: all.stationUrl, stationKey: all.stationKey, stationShared: all.stationShared, lastRead: all.lastRead, asArtist: all.asArtist } : all;
  AsyncStorage.setItem(hosted ? KEY + '.device' : KEY, JSON.stringify(save)).catch(() => {});
}

AsyncStorage.getItem(hosted ? KEY + '.device' : KEY)
  .then((raw) => { state = { ...state, ...(raw ? JSON.parse(raw) : {}), ready: !hosted }; listeners.forEach((l) => l()); })
  .catch(() => { state = { ...state, ready: !hosted }; listeners.forEach((l) => l()); });

export function useStore<T>(pick: (s: State) => T): T {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => pick(state), () => pick(state));
}
export const getState = () => state;
// The station address in use: one typed on this device wins, otherwise the shared one.
// An admin posts in chat as Ma’s House unless they have switched to their artist profile.
export const postsAsHouse = (s: { session: Session | null; asArtist: boolean }) => s.session?.role === 'admin' && !(s.asArtist && s.session.artistSlug);
export const stationAddress = (s: { stationUrl: string; stationShared: string }) => s.stationUrl || s.stationShared;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---------- hosted mode ----------
const rolesFor = (min: Role): Role[] | undefined => (min === 'visitor' ? undefined : min === 'alumni' ? ['alumni', 'admin'] : ['admin']);
const person = (id: string) => state.people.find((p) => p.id === id);
const toMessage = (m: any): Message => ({
  id: String(m.id), channelId: m.channel_id, author: person(m.author)?.name || 'Member', authorId: m.author, role: person(m.author)?.role || 'visitor', house: !!m.as_house,
  text: m.body, at: Date.parse(m.created_at), mine: m.author === state.session?.id,
});
const toChannel = (c: any): Channel => ({
  id: c.id, name: c.name, kind: c.kind, about: c.about || undefined, roles: rolesFor(c.min_role), artist: c.artist || undefined,
  date: c.visit_date || undefined, archived: c.archived, createdBy: person(c.created_by)?.name, mine: c.created_by === state.session?.id,
});
const toSubmission = (x: any): Submission => ({
  id: String(x.id), kind: x.kind, title: x.title, date: x.dates || '', venue: x.venue || '', link: x.link || '', details: x.details || '',
  by: x.author_name || 'Alumni', artistSlug: x.artist_slug || undefined, status: x.status, at: Date.parse(x.created_at),
});
const fail = (e: { message?: string } | null | undefined) => { if (e) { set({ error: friendly(e.message || String(e)) }); refresh(); } };
const friendly = (m: string) => (/row-level security|permission denied/i.test(m) ? 'Your account is not allowed to do that.'
  : /fetch|network/i.test(m) ? 'Could not reach Ma\u2019s House online. Check your connection.' : m);

let live: ReturnType<typeof db.channel> | null = null;
let refreshing: Promise<void> | null = null;

function refresh(): Promise<void> {
  if (!hosted) return Promise.resolve();
  if (!refreshing) refreshing = load().catch((e) => set({ ready: true, error: friendly(String(e?.message || e)) })).finally(() => { refreshing = null; });
  return refreshing;
}

async function load() {
  const { data: auth } = await db.auth.getSession();
  const user = auth.session?.user;
  const [pages, settings, subs, viewing] = await Promise.all([
    db.from('artist_pages').select('*'),
    db.from('app_settings').select('key,value'),
    db.from('submissions').select('*').order('created_at', { ascending: false }),
    db.from('on_view').select('artwork_id'),
  ]);
  if (viewing.data) state = { ...state, onView: viewing.data.map((x: any) => String(x.artwork_id)) };
  const shared = (settings.data || []).find((x: any) => x.key === 'station_url')?.value;
  if (typeof shared === 'string' && shared !== state.stationShared) state = { ...state, stationShared: shared };
  const profiles: Record<string, Profile> = {};
  for (const p of pages.data || []) profiles[p.artist_slug] = { bio: p.bio || '', statement: p.statement || '', website: p.website || '', instagram: p.instagram || '', basedIn: p.based_in || '', updatedAt: Date.parse(p.updated_at) };
  if (!user) {
    if (live) { db.removeChannel(live); live = null; }
    set({ ready: true, session: null, people: [], channels: [], messages: [], profiles, submissions: (subs.data || []).map(toSubmission) });
    return;
  }
  const [pp, ch, ms] = await Promise.all([
    db.from('profiles').select('id,name,role,artist_slug').order('name'),
    db.from('channels').select('*').order('created_at'),
    db.from('messages').select('*').order('created_at', { ascending: false }).limit(1000),
  ]);
  const people: Person[] = (pp.data || []).map((p: any) => ({ id: p.id, name: p.name, role: p.role, artistSlug: p.artist_slug || undefined }));
  const me = people.find((p) => p.id === user.id);
  state = { ...state, people, session: { id: user.id, name: me?.name || (user.email || '').split('@')[0], email: user.email || '', role: me?.role || 'visitor', artistSlug: me?.artistSlug } };
  set({
    ready: true, profiles, submissions: (subs.data || []).map(toSubmission),
    channels: (ch.data || []).map(toChannel), messages: (ms.data || []).reverse().map(toMessage),
    error: pp.error || ch.error || ms.error ? friendly((pp.error || ch.error || ms.error)!.message) : state.error,
  });
  if (!live) {
    live = db.channel('live')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (p) => gotMessage(p.new))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'channels' }, () => refresh())
      .subscribe();
  }
}

function gotMessage(row: any) {
  if (!person(row.author)) { refresh(); return; }           // someone new: reload names first
  const id = String(row.id);
  if (state.messages.some((m) => m.id === id)) return;
  const m = toMessage(row);
  const temp = m.mine ? state.messages.find((x) => x.id.startsWith('tmp-') && x.channelId === m.channelId && x.text === m.text) : undefined;
  set({ messages: temp ? state.messages.map((x) => (x === temp ? m : x)) : [...state.messages, m] });
}

if (hosted) {
  // Supabase asks that no other Supabase call is awaited inside this callback, hence the timeout.
  db.auth.onAuthStateChange(() => { setTimeout(refresh, 0); });
  refresh();
}

// ---------- actions ----------
export const actions = {
  clearError() { set({ error: '' }); },
  refresh,

  // Preview sign-in (no backend).
  signIn(session: Session) { if (!hosted) set({ session }); },
  // Hosted sign-in: a 6-digit code (and a link) is emailed; no passwords.
  async requestCode(email: string, name: string): Promise<string> {
    const { error } = await db.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: true, data: name.trim() ? { name: name.trim() } : undefined,
        emailRedirectTo: Platform.OS === 'web' ? (typeof window !== 'undefined' ? window.location.origin + (process.env.EXPO_BASE_URL || '') + '/login' : undefined) : Linking.createURL('/login') },
    });
    return error ? friendly(error.message) : '';
  },
  // Password sign-in, for the few accounts Ma's House gives a password (app store reviewers).
  async passwordSignIn(email: string, password: string): Promise<string> {
    const { error } = await db.auth.signInWithPassword({ email: email.trim(), password });
    return error ? friendly(error.message) : '';
  },
  async verifyCode(email: string, code: string): Promise<string> {
    const { error } = await db.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
    return error ? friendly(error.message) : '';
  },
  // Phone app: the emailed link opens the app with the sign-in tokens after the # in its address.
  async openedLink(url: string) {
    if (!hosted || !url.includes('#')) return;
    const p = new URLSearchParams(url.slice(url.indexOf('#') + 1));
    const access_token = p.get('access_token'), refresh_token = p.get('refresh_token');
    if (access_token && refresh_token) fail((await db.auth.setSession({ access_token, refresh_token })).error);
    else if (p.get('error_description')) set({ error: 'That sign-in link did not work: ' + p.get('error_description') + '. Ask for a new one.' });
  },
  async rename(name: string) {
    const s = state.session;
    if (!hosted || !s?.id || !name.trim()) return;
    fail((await db.from('profiles').update({ name: name.trim() }).eq('id', s.id)).error);
    refresh();
  },
  signOut() { if (hosted) db.auth.signOut().then(({ error }) => fail(error)); else set({ session: null }); },

  // Admin: make this station address the one every app uses by itself.
  async shareStation(url: string): Promise<string> {
    if (!hosted) return '';
    const { error } = await db.from('app_settings').upsert({ key: 'station_url', value: url, updated_at: new Date().toISOString() });
    if (!error) set({ stationShared: url });
    return error ? friendly(error.message) : '';
  },
  // Admin: mark an artwork as on view at the house, or take it off view.
  async setOnView(id: string, on: boolean): Promise<string> {
    const before = state.onView;
    set({ onView: on ? [...before.filter((x) => x !== id), id] : before.filter((x) => x !== id) });
    if (!hosted) return '';
    const res = on ? await db.from('on_view').insert({ artwork_id: id }) : await db.from('on_view').delete().eq('artwork_id', id);
    const error = res.error && res.error.code !== '23505' ? res.error : null;   // already marked is fine
    if (error) set({ onView: before });
    return error ? friendly(error.message) : '';
  },
  // Admin who is also an artist: switch between Ma’s House and their own artist profile.
  actAsArtist(on: boolean) { set({ asArtist: on }); },
  setStation(stationUrl: string, stationKey: string) {
    set({ stationUrl: stationUrl.trim().replace(/\/+$/, ''), stationKey: stationKey.trim().toUpperCase() });
  },
  send(channelId: string, text: string) {
    const s = state.session;
    if (!s || !text.trim()) return;
    const m: Message = { id: (hosted ? 'tmp-' : '') + uid(), channelId, author: s.name, role: s.role, house: postsAsHouse(state), text: text.trim(), at: Date.now(), mine: true };
    set({ messages: [...state.messages, m], lastRead: { ...state.lastRead, [channelId]: Date.now() } });
    if (!hosted) return;
    db.from('messages').insert({ channel_id: channelId, author: s.id, body: m.text, as_house: !!m.house }).select().single().then(({ data, error }) => {
      if (error) { set({ messages: state.messages.filter((x) => x.id !== m.id) }); fail(error); return; }
      const real = toMessage(data);
      set({ messages: state.messages.some((x) => x.id === real.id) ? state.messages.filter((x) => x.id !== m.id) : state.messages.map((x) => (x.id === m.id ? real : x)) });
    });
  },
  markRead(channelId: string) { set({ lastRead: { ...state.lastRead, [channelId]: Date.now() } }); },
  addChannel(name: string, about: string) {
    const id = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!id || state.channels.some((c) => c.id === id)) return null;
    set({ channels: [...state.channels, { id, name: id, kind: 'channel', about: about.trim(), createdBy: state.session?.name, mine: true }] });
    if (hosted) db.from('channels').insert({ id, name: id, kind: 'channel', about: about.trim(), min_role: 'visitor', created_by: state.session?.id }).then(({ error }) => fail(error));
    return id;
  },
  addVisit(artist: string, visitor: string, date: string, about: string) {
    const id = 'visit-' + uid();
    const c: Channel = { id, name: `${artist.trim()} \u00d7 ${visitor.trim()}`, kind: 'visit', artist: artist.trim(), date, about: about.trim(), createdBy: state.session?.name, mine: true,
      roles: hosted ? ['alumni', 'admin'] : undefined };
    set({ channels: [...state.channels, c] });
    if (hosted) db.from('channels').insert({ id, name: c.name, kind: 'visit', about: c.about, min_role: 'alumni', artist: c.artist, visit_date: date.trim(), created_by: state.session?.id }).then(({ error }) => fail(error));
    return id;
  },
  setArchived(id: string, archived: boolean) {
    set({ channels: state.channels.map((c) => (c.id === id ? { ...c, archived } : c)) });
    if (hosted) db.from('channels').update({ archived }).eq('id', id).then(({ error }) => fail(error));
  },
  saveProfile(slug: string, p: Profile) {
    set({ profiles: { ...state.profiles, [slug]: { ...p, updatedAt: Date.now() } } });
    if (hosted) db.from('artist_pages').upsert({ artist_slug: slug, bio: p.bio || '', statement: p.statement || '', based_in: p.basedIn || '', website: p.website || '', instagram: p.instagram || '',
      updated_by: state.session?.id, updated_at: new Date().toISOString() }).then(({ error }) => fail(error));
  },
  submit(sub: Omit<Submission, 'id' | 'status' | 'at' | 'by'>) {
    const s = state.session;
    if (!s) return;
    set({ submissions: [{ ...sub, id: 'tmp-' + uid(), status: 'pending', at: Date.now(), by: s.name }, ...state.submissions] });
    if (hosted) db.from('submissions').insert({ kind: sub.kind, title: sub.title, venue: sub.venue, dates: sub.date, link: sub.link, details: sub.details,
      artist_slug: sub.artistSlug || null, author: s.id, author_name: s.name }).then(({ error }) => { fail(error); if (!error) refresh(); });
  },
  approve(id: string) {
    set({ submissions: state.submissions.map((x) => (x.id === id ? { ...x, status: 'approved' } : x)) });
    if (hosted) db.from('submissions').update({ status: 'approved' }).eq('id', id).then(({ error }) => fail(error));
  },
  removeSubmission(id: string) {
    set({ submissions: state.submissions.filter((x) => x.id !== id) });
    if (hosted) db.from('submissions').delete().eq('id', id).then(({ error }) => fail(error));
  },
  // Admin: decide who is alumni or admin, and which artist page an alum may edit.
  setPerson(id: string, role: Role, artistSlug?: string) {
    set({ people: state.people.map((p) => (p.id === id ? { ...p, role, artistSlug } : p)) });
    if (hosted) db.from('profiles').update({ role, artist_slug: artistSlug || null }).eq('id', id).then(({ error }) => fail(error));
  },
};

export const canSee = (c: Channel, s: Session | null) => !c.roles || (!!s && c.roles.includes(s.role));

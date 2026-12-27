import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Chip, Field, H2, Note, P, Page, Row, SignInPrompt } from '@/components/ui';
import { niceDate } from '@/lib/site';
import { actions, canSee, hosted, useStore } from '@/lib/store';
import { colors } from '@/lib/theme';

export default function Community() {
  const session = useStore((s) => s.session);
  const channels = useStore((s) => s.channels);
  const messages = useStore((s) => s.messages);
  const lastRead = useStore((s) => s.lastRead);
  const [tab, setTab] = useState<'channels' | 'visits' | 'archive'>('channels');
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ a: '', b: '', c: '', d: '' });
  const [q, setQ] = useState('');
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  if (!session) return <Page width={720}><H2>Community chat</H2><SignInPrompt what="join the chat rooms and studio visits" /></Page>;
  const member = session.role !== 'visitor';
  const unread = (id: string) => messages.filter((m) => m.channelId === id && m.at > (lastRead[id] || 0) && !(m.mine ?? m.author === session.name)).length;
  const last = (id: string) => { const m = messages.filter((x) => x.channelId === id).at(-1); return m ? `${m.author}: ${m.text}` : ''; };
  const badge = (id: string) => (unread(id) ? <View style={{ backgroundColor: colors.red, borderRadius: 12, minWidth: 24, height: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}>
    <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>{unread(id)}</Text></View> : null);

  const rooms = channels.filter((c) => c.kind === 'channel' && canSee(c, session));
  const visits = channels.filter((c) => c.kind === 'visit' && !!c.archived === (tab === 'archive'))
    .filter((c) => !q || `${c.name} ${c.about} ${messages.filter((m) => m.channelId === c.id).map((m) => m.text).join(' ')}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const create = () => {
    const id = tab === 'channels' ? actions.addChannel(f.a, f.b) : actions.addVisit(f.a, f.b, f.c, f.d);
    if (id) { setAdding(false); setF({ a: '', b: '', c: '', d: '' }); router.push(`/chat/${id}` as any); }
  };

  return (
    <Page width={820}>
      {hosted ? null : <Note>Preview: messages stay on this device until the hosted backend is switched on. Then these rooms are shared live between the phone app and the website.</Note>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 12 }}>
        <Chip label="Channels" on={tab === 'channels'} onPress={() => { setTab('channels'); setAdding(false); }} />
        {member ? <Chip label="Studio visits" on={tab === 'visits'} onPress={() => { setTab('visits'); setAdding(false); }} /> : null}
        {member ? <Chip label="Visit archive" on={tab === 'archive'} onPress={() => { setTab('archive'); setAdding(false); }} /> : null}
      </View>

      {tab === 'channels' ? rooms.map((c) => (
        <Row key={c.id} title={`# ${c.name}`} sub={last(c.id) || c.about} right={badge(c.id)} onPress={() => router.push(`/chat/${c.id}` as any)} />
      )) : (
        <>
          {tab === 'archive' ? <Field label="Search the archive" value={q} onChangeText={setQ} placeholder="Artist, visitor or a word from the conversation" /> : null}
          {visits.length ? visits.map((c) => (
            <Row key={c.id} title={c.name} sub={[c.date && niceDate(c.date), last(c.id) || c.about].filter(Boolean).join('  ·  ')} right={badge(c.id)}
              onPress={() => router.push(`/chat/${c.id}` as any)} />
          )) : <P muted>{tab === 'archive' ? 'No archived studio visits yet.' : 'No open studio visits. Start one to keep the conversation and notes together.'}</P>}
        </>
      )}

      {tab !== 'archive' && (tab === 'visits' || session.role === 'admin') ? (
        adding ? (
          <View style={{ marginTop: 12, padding: 14, backgroundColor: colors.card, borderRadius: 10, borderWidth: 1, borderColor: colors.line }}>
            {tab === 'channels' ? (
              <>
                <Field label="Channel name" value={f.a} onChangeText={set('a')} autoCapitalize="none" />
                <Field label="What it is for" value={f.b} onChangeText={set('b')} />
              </>
            ) : (
              <>
                <Field label="Artist" value={f.a} onChangeText={set('a')} autoCapitalize="words" />
                <Field label="Visitor (curator, writer, collector, class…)" value={f.b} onChangeText={set('b')} autoCapitalize="words" />
                <Field label="Date" value={f.c} onChangeText={set('c')} placeholder="2027-01-15" hint="Year-month-day" />
                <Field label="What the visit is about" value={f.d} onChangeText={set('d')} multiline />
              </>
            )}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="Create" onPress={create} disabled={!f.a.trim() || (tab === 'visits' && !f.b.trim())} />
              <Button title="Cancel" kind="plain" onPress={() => setAdding(false)} />
            </View>
          </View>
        ) : <View style={{ alignItems: 'flex-start', marginTop: 8 }}><Button title={tab === 'channels' ? 'New channel' : 'New studio visit'} kind="plain" onPress={() => setAdding(true)} /></View>
      ) : null}
    </Page>
  );
}

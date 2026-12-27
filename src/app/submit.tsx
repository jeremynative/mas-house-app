import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Button, Chip, Field, Note, P, Page, SignInPrompt } from '@/components/ui';
import { actions, useStore } from '@/lib/store';

export default function Submit() {
  const session = useStore((s) => s.session);
  const [kind, setKind] = useState<'show' | 'news'>('show');
  const [f, setF] = useState({ title: '', date: '', venue: '', link: '', details: '' });
  const [sent, setSent] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  if (!session) return <Page width={720}><SignInPrompt what="share a show or news" /></Page>;
  if (session.role === 'visitor') return <Page width={720}><P>Sharing shows and news is for Ma’s House alumni artists.</P></Page>;
  if (sent) return (
    <Page width={720}>
      <Note tone="good">Sent to Ma’s House. Once it is approved it appears under Shows or News and on your artist page, and Ma’s House may repost it.</Note>
      <View style={{ alignItems: 'flex-start' }}><Button title="Done" onPress={() => router.back()} /></View>
    </Page>
  );
  return (
    <Page width={720}>
      <P muted>Tell Ma’s House about your exhibition, award, publication or other news so it can be shared and reposted.</P>
      <View style={{ flexDirection: 'row', gap: 8, marginVertical: 14 }}>
        <Chip label="A show" on={kind === 'show'} onPress={() => setKind('show')} />
        <Chip label="News" on={kind === 'news'} onPress={() => setKind('news')} />
      </View>
      <Field label={kind === 'show' ? 'Show title' : 'Headline'} value={f.title} onChangeText={set('title')} />
      {kind === 'show' ? <>
        <Field label="Where" value={f.venue} onChangeText={set('venue')} placeholder="Gallery or museum, city" />
        <Field label="Dates" value={f.date} onChangeText={set('date')} placeholder="Feb 3 to Mar 20, 2027" />
      </> : null}
      <Field label="Link" value={f.link} onChangeText={set('link')} autoCapitalize="none" keyboardType="url" placeholder="https://" />
      <Field label="Details" value={f.details} onChangeText={set('details')} multiline />
      <Button title="Send to Ma’s House" disabled={!f.title.trim()}
        onPress={() => { actions.submit({ kind, ...f, artistSlug: session.artistSlug }); setSent(true); }} />
    </Page>
  );
}

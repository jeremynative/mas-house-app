import { Share, Text, View } from 'react-native';
import { Button, H2, P, Page } from '@/components/ui';
import { actions, useStore } from '@/lib/store';
import { colors } from '@/lib/theme';
import type { Submission } from '@/lib/types';

const caption = (x: Submission) =>
  [x.kind === 'show' ? `Ma’s House alum ${x.by} in “${x.title}”` : `News from Ma’s House alum ${x.by}: ${x.title}`,
    [x.venue, x.date].filter(Boolean).join(', '), x.details, x.link].filter(Boolean).join('\n');

export default function Review() {
  const admin = useStore((s) => s.session?.role === 'admin');
  const subs = useStore((s) => s.submissions);
  if (!admin) return <Page><P>Only Ma’s House admins can review submissions.</P></Page>;
  const card = (x: Submission) => (
    <View key={x.id} style={{ backgroundColor: colors.card, borderRadius: 10, borderWidth: 1, borderColor: colors.line, padding: 14, marginBottom: 10 }}>
      <Text style={{ fontSize: 13, color: colors.muted, fontWeight: '700' }}>{x.kind === 'show' ? 'SHOW' : 'NEWS'}  ·  from {x.by}</Text>
      <Text style={{ fontSize: 17, fontWeight: '700', color: colors.ink, marginVertical: 4 }}>{x.title}</Text>
      <P muted>{[x.venue, x.date, x.link].filter(Boolean).join('  ·  ')}</P>
      {x.details ? <P>{x.details}</P> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 }}>
        {x.status === 'pending' ? <Button title="Approve" onPress={() => actions.approve(x.id)} /> : null}
        <Button title="Repost…" kind="plain" onPress={() => Share.share({ message: caption(x) }).catch(() => {})} />
        <Button title="Remove" kind="danger" onPress={() => actions.removeSubmission(x.id)} />
      </View>
    </View>
  );
  const pending = subs.filter((x) => x.status === 'pending'), approved = subs.filter((x) => x.status === 'approved');
  return (
    <Page width={720}>
      <P muted>Approve to show a submission in the app. Repost opens your share sheet with a caption ready, so you choose where it goes. Nothing is posted automatically.</P>
      <H2>Waiting for review</H2>
      {pending.length ? pending.map(card) : <P muted>Nothing waiting.</P>}
      <H2>Approved</H2>
      {approved.length ? approved.map(card) : <P muted>None yet.</P>}
    </Page>
  );
}

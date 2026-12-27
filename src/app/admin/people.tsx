import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Chip, Field, H1, P, Page, s } from '@/components/ui';
import { loadArtists, useFeed } from '@/lib/site';
import { actions, hosted, useStore } from '@/lib/store';
import { colors } from '@/lib/theme';
import type { Person, Role } from '@/lib/types';

const ROLES: { role: Role; label: string }[] = [
  { role: 'visitor', label: 'Visitor' }, { role: 'alumni', label: 'Alumni' }, { role: 'admin', label: 'Admin' },
];

function PersonCard({ p, me }: { p: Person; me: boolean }) {
  const artists = useFeed(loadArtists);
  const [find, setFind] = useState('');
  const linked = (artists.data || []).find((a) => a.slug === p.artistSlug);
  const matches = find.length >= 2 ? (artists.data || []).filter((a) => a.name.toLowerCase().includes(find.toLowerCase())).slice(0, 6) : [];
  return (
    <View style={[s.card, { padding: 14, marginBottom: 12 }]}>
      <Text style={{ fontSize: 17, fontWeight: '700', color: colors.ink }}>{p.name}{me ? '  (you)' : ''}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
        {ROLES.map((r) => <Chip key={r.role} label={r.label} on={p.role === r.role}
          onPress={() => { if (!(me && r.role !== 'admin')) actions.setPerson(p.id, r.role, r.role === 'alumni' ? p.artistSlug : undefined); }} />)}
      </View>
      {me ? <P muted>You cannot remove your own admin access. Another admin can.</P> : null}
      {p.role === 'alumni' ? (
        <View style={{ marginTop: 12 }}>
          {p.artistSlug ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <Text style={{ fontSize: 15, color: colors.ink }}>Can edit the artist page: {linked ? linked.name : p.artistSlug}</Text>
              <Button title="Unlink" kind="plain" onPress={() => actions.setPerson(p.id, 'alumni', undefined)} />
            </View>
          ) : (
            <>
              <Field label="Link their artist page" value={find} onChangeText={setFind} hint="Type the name as it appears on mashouse.studio. Until a page is linked they cannot edit one." />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: -6 }}>
                {matches.map((a) => <Chip key={a.slug} label={a.label ? `${a.name} (${a.label})` : a.name} onPress={() => { actions.setPerson(p.id, 'alumni', a.slug); setFind(''); }} />)}
              </View>
            </>
          )}
        </View>
      ) : null}
    </View>
  );
}

export default function People() {
  const session = useStore((st) => st.session);
  const people = useStore((st) => st.people);
  const [q, setQ] = useState('');
  if (!hosted || session?.role !== 'admin') return <Page><P>This page is for Ma’s House admins.</P></Page>;
  const shown = people.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <Page width={720}>
      <H1>People and roles</H1>
      <P muted>Everyone who has signed in. New people start as visitors. Alumni can use the alumni room and studio visits, share shows and news, and edit the artist page you link to them. Admins can do everything.</P>
      <View style={{ marginTop: 12 }}><Field label="Find a person" value={q} onChangeText={setQ} /></View>
      {shown.map((p) => <PersonCard key={p.id} p={p} me={p.id === session.id} />)}
      {!shown.length ? <P muted>Nobody matches.</P> : null}
    </Page>
  );
}

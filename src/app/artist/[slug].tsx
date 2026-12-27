import { Image } from 'expo-image';
import { Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { ArtworkCard, Button, Field, Grid, H1, H2, Loading, Note, P, Page, Row, useWide } from '@/components/ui';
import { artistSlugOf, useCatalog } from '@/lib/catalog';
import { loadArtistPage, useFeed } from '@/lib/site';
import { actions, hosted, useStore } from '@/lib/store';
import { colors } from '@/lib/theme';

export default function ArtistScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const page = useFeed(() => loadArtistPage(slug), [slug]);
  const catalog = useCatalog();
  const session = useStore((s) => s.session);
  const profile = useStore((s) => s.profiles[slug]);
  const shared = useStore((s) => s.submissions).filter((x) => x.artistSlug === slug && x.status === 'approved');
  const wide = useWide();
  const mine = !!session && session.role !== 'visitor' && session.artistSlug === slug;
  const canEdit = mine || session?.role === 'admin';
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState({ bio: '', statement: '', website: '', instagram: '', basedIn: '' });
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  if (!page.data) return <Page>{page.data === null && !page.error ? <Loading /> : <Loading error={page.error || 'This artist page was not found.'} />}</Page>;
  const a = page.data;
  const works = catalog.filter((w) => w.kind === 'artwork' && (artistSlugOf(w) === slug || (w.artist && w.artist.toLowerCase() === a.name.toLowerCase())));
  const bio = profile?.bio?.trim() || a.text;
  const statement = profile?.statement?.trim() || a.statement;
  const startEdit = () => { setF({ bio: profile?.bio ?? a.text, statement: profile?.statement ?? a.statement, website: profile?.website ?? '', instagram: profile?.instagram ?? '', basedIn: profile?.basedIn ?? '' }); setEditing(true); };
  const link = (u: string) => WebBrowser.openBrowserAsync(/^https?:\/\//.test(u) ? u : 'https://' + u);

  return (
    <Page>
      <Stack.Screen options={{ title: a.name }} />
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 20 }}>
        {a.image ? <Image source={a.image} style={{ width: wide ? 320 : '100%', aspectRatio: 4 / 3, borderRadius: 10, backgroundColor: '#eee9df' }} contentFit="cover" accessibilityLabel={`Portrait of ${a.name}`} /> : null}
        <View style={{ flex: 1 }}>
          <H1>{a.name}</H1>
          <P muted>{[a.label && `Resident artist, ${a.label}`, profile?.basedIn && `Based in ${profile.basedIn}`].filter(Boolean).join('  ·  ')}</P>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginVertical: 12 }}>
            {(profile?.website || a.website) ? <Button title="Website" kind="plain" onPress={() => link(profile?.website || a.website)} /> : null}
            {(profile?.instagram || a.instagram) ? <Button title="Instagram" kind="plain" onPress={() => link(profile?.instagram ? `https://instagram.com/${profile.instagram.replace(/^@/, '')}` : a.instagram)} /> : null}
            <Button title="Page on mashouse.studio" kind="plain" onPress={() => link(a.link)} />
            {canEdit && !editing ? <Button title={mine ? 'Edit my page' : 'Edit page'} onPress={startEdit} /> : null}
          </View>
        </View>
      </View>

      {editing ? (
        <View style={{ marginTop: 16 }}>
          <Note>{hosted ? "Your changes show on this page in the app as soon as you save. They do not change mashouse.studio." : "Preview: your changes are saved on this device only."}</Note>
          <Field label="About you and your work" value={f.bio} onChangeText={set('bio')} multiline style={{ minHeight: 220 }} />
          <Field label="Artist statement" hint="Optional. In your own words, what your work is about." value={f.statement} onChangeText={set('statement')} multiline style={{ minHeight: 140 }} />
          <Field label="Based in" value={f.basedIn} onChangeText={set('basedIn')} />
          <Field label="Website" value={f.website} onChangeText={set('website')} autoCapitalize="none" keyboardType="url" />
          <Field label="Instagram" value={f.instagram} onChangeText={set('instagram')} autoCapitalize="none" placeholder="@name" />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Save" onPress={() => { actions.saveProfile(slug, { ...f }); setEditing(false); }} />
            <Button title="Cancel" kind="plain" onPress={() => setEditing(false)} />
          </View>
        </View>
      ) : (
        <View style={{ marginTop: 16, maxWidth: 760 }}>
          {bio ? bio.split(/\n+/).map((para, i) => <View key={i} style={{ marginBottom: 12 }}><P>{para}</P></View>) : <P muted>No biography has been added for this artist yet.</P>}
          {statement ? <><H2>Artist statement</H2>{statement.split(/\n+/).map((para, i) => <View key={i} style={{ marginBottom: 12 }}><P>{para}</P></View>)}</> : null}
          {a.facts.length ? (
            <View style={{ marginTop: 6, borderTopWidth: 1, borderColor: colors.line }}>
              {a.facts.map(([k, v]) => (
                <View key={k} style={{ flexDirection: 'row', paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.line }}>
                  <Text style={{ width: 130, color: colors.muted, fontSize: 15 }}>{k}</Text>
                  <Text style={{ flex: 1, color: colors.ink, fontSize: 15, fontWeight: '600' }}>{v}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      )}

      {shared.length ? <H2>Shows and news</H2> : null}
      {shared.map((x) => <Row key={x.id} title={x.title} sub={[x.venue, x.date, x.details].filter(Boolean).join('  ·  ')} onPress={() => x.link && link(x.link)} />)}
      {works.length ? <><H2>Works at Ma’s House</H2><Grid items={works} render={(w) => <ArtworkCard a={w} />} /></> : null}
    </Page>
  );
}

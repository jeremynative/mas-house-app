import { Image } from 'expo-image';
import { Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { View } from 'react-native';
import { ArtworkCard, Button, Field, Grid, H1, H2, Loading, Note, P, Page, Row, useWide } from '@/components/ui';
import { artistSlugOf, useCatalog } from '@/lib/catalog';
import { loadArtistPage, useFeed } from '@/lib/site';
import { actions, hosted, useStore } from '@/lib/store';

export default function ArtistScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const page = useFeed(() => loadArtistPage(slug), [slug]);
  const catalog = useCatalog();
  const session = useStore((s) => s.session);
  const profile = useStore((s) => s.profiles[slug]);
  const shared = useStore((s) => s.submissions).filter((x) => x.artistSlug === slug && x.status === 'approved');
  const wide = useWide();
  const mine = session?.role === 'alumni' && session.artistSlug === slug;
  const canEdit = mine || session?.role === 'admin';
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState({ bio: '', website: '', instagram: '', basedIn: '' });
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  if (!page.data) return <Page>{page.data === null && !page.error ? <Loading /> : <Loading error={page.error || 'This artist page was not found.'} />}</Page>;
  const a = page.data;
  const works = catalog.filter((w) => w.kind === 'artwork' && (artistSlugOf(w) === slug || (w.artist && w.artist.toLowerCase() === a.name.toLowerCase())));
  const bio = profile?.bio?.trim() || a.text;
  const startEdit = () => { setF({ bio: profile?.bio ?? a.text, website: profile?.website ?? '', instagram: profile?.instagram ?? '', basedIn: profile?.basedIn ?? '' }); setEditing(true); };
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
            {profile?.website ? <Button title="Website" kind="plain" onPress={() => link(profile.website!)} /> : null}
            {profile?.instagram ? <Button title={`@${profile.instagram.replace(/^@/, '')}`} kind="plain" onPress={() => link(`https://instagram.com/${profile.instagram!.replace(/^@/, '')}`)} /> : null}
            <Button title="Page on mashouse.studio" kind="plain" onPress={() => link(a.link)} />
            {canEdit && !editing ? <Button title={mine ? 'Edit my page' : 'Edit page'} onPress={startEdit} /> : null}
          </View>
        </View>
      </View>

      {editing ? (
        <View style={{ marginTop: 16 }}>
          <Note>{hosted ? "Your changes show on this page in the app as soon as you save. They do not change mashouse.studio." : "Preview: your changes are saved on this device only."}</Note>
          <Field label="About you and your work" value={f.bio} onChangeText={set('bio')} multiline style={{ minHeight: 220 }} />
          <Field label="Based in" value={f.basedIn} onChangeText={set('basedIn')} />
          <Field label="Website" value={f.website} onChangeText={set('website')} autoCapitalize="none" keyboardType="url" />
          <Field label="Instagram" value={f.instagram} onChangeText={set('instagram')} autoCapitalize="none" placeholder="@name" />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Save" onPress={() => { actions.saveProfile(slug, { ...f }); setEditing(false); }} />
            <Button title="Cancel" kind="plain" onPress={() => setEditing(false)} />
          </View>
        </View>
      ) : (
        <View style={{ marginTop: 16, maxWidth: 760 }}><P>{bio}</P></View>
      )}

      {shared.length ? <H2>Shows and news</H2> : null}
      {shared.map((x) => <Row key={x.id} title={x.title} sub={[x.venue, x.date, x.details].filter(Boolean).join('  ·  ')} onPress={() => x.link && link(x.link)} />)}
      {works.length ? <><H2>Works at Ma’s House</H2><Grid items={works} render={(w) => <ArtworkCard a={w} />} /></> : null}
    </Page>
  );
}

import { Image } from 'expo-image';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Button, Chip, Grid, H2, Loading, P, Page, Row, s } from '@/components/ui';
import { loadArtists, loadExhibitions, loadNews, loadUpcoming, niceDate, useFeed } from '@/lib/site';
import { useStore } from '@/lib/store';
import { colors } from '@/lib/theme';
import type { Artist } from '@/lib/types';

function ArtistCard({ a }: { a: Artist }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={a.name} onPress={() => router.push(`/artist/${a.slug}` as any)} style={s.card}>
      <Image source={a.image || undefined} style={s.cardImg} contentFit="cover" />
      <View style={{ padding: 10 }}>
        <Text numberOfLines={2} style={s.cardTitle}>{a.name}</Text>
        {a.label ? <Text numberOfLines={1} style={s.cardSub}>{a.label}</Text> : null}
      </View>
    </Pressable>
  );
}

export default function ArtistsScreen() {
  const [tab, setTab] = useState<'artists' | 'shows' | 'news'>('artists');
  const [q, setQ] = useState('');
  const session = useStore((st) => st.session);
  const shared = useStore((st) => st.submissions).filter((x) => x.status === 'approved');
  const artists = useFeed(loadArtists);
  const upcoming = useFeed(loadUpcoming);
  const shows = useFeed(loadExhibitions);
  const news = useFeed(loadNews);
  const open = (url: string) => url && WebBrowser.openBrowserAsync(url);
  const now = new Date().toISOString().slice(0, 10);

  return (
    <Page>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
        <Chip label="Artists" on={tab === 'artists'} onPress={() => setTab('artists')} />
        <Chip label="Shows and events" on={tab === 'shows'} onPress={() => setTab('shows')} />
        <Chip label="News" on={tab === 'news'} onPress={() => setTab('news')} />
      </View>

      {tab === 'artists' ? (
        <>
          <TextInput accessibilityLabel="Search artists" value={q} onChangeText={setQ} placeholder="Search artists" placeholderTextColor="#a39c90" style={[s.input, { marginBottom: 14 }]} />
          {artists.data ? <Grid items={artists.data.filter((a) => a.name.toLowerCase().includes(q.toLowerCase()))} render={(a) => <ArtistCard a={a} />} /> : <Loading error={artists.error} />}
        </>
      ) : null}

      {tab === 'shows' ? (
        <>
          {session && session.role !== 'visitor' ? <View style={{ alignItems: 'flex-start', marginBottom: 6 }}><Button title="Share a show or news" kind="plain" onPress={() => router.push('/submit' as any)} /></View> : null}
          {shared.filter((x) => x.kind === 'show').length ? <H2>From our alumni</H2> : null}
          {shared.filter((x) => x.kind === 'show').map((x) => <Row key={x.id} title={x.title} sub={[x.by, x.venue, x.date].filter(Boolean).join('  ·  ')} onPress={() => open(x.link)} />)}
          <View style={{ alignItems: 'flex-start', marginTop: 6 }}>
            <Button title="Current exhibitions on mashouse.studio" kind="plain" onPress={() => open('https://www.mashouse.studio/exhibitions/')} />
          </View>
          <H2>Coming up</H2>
          {upcoming.data ? (upcoming.data.length ? upcoming.data.filter((e) => !e.exhibit || e.start.slice(0, 10) > now).map((e) =>
            <Row key={e.id} title={e.title} sub={niceDate(e.start, !e.allDay)} image={e.image} onPress={() => open(e.link)} />) : <P muted>Nothing scheduled right now.</P>) : <Loading error={upcoming.error} />}
          <H2>Past exhibitions and receptions</H2>
          {shows.data ? shows.data.filter((e) => e.end.slice(0, 10) < now).map((e) =>
            <Row key={e.id} title={e.title} sub={`${niceDate(e.start)} to ${niceDate(e.end)}`} image={e.image} onPress={() => open(e.link)} />) : null}
        </>
      ) : null}

      {tab === 'news' ? (
        <>
          {shared.filter((x) => x.kind === 'news').length ? <H2>From our alumni</H2> : null}
          {shared.filter((x) => x.kind === 'news').map((x) => <Row key={x.id} title={x.title} sub={[x.by, x.details].filter(Boolean).join('  ·  ')} onPress={() => open(x.link)} />)}
          {news.data ? news.data.map((n) => <Row key={n.id} title={n.title} sub={`${niceDate(n.date)}  ·  ${n.excerpt}`} image={n.image} onPress={() => open(n.link)} />) : <Loading error={news.error} />}
        </>
      ) : null}
    </Page>
  );
}

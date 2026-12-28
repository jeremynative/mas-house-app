import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Image } from 'expo-image';
import { ZoomImage } from '@/components/ZoomImage';
import { useStatus } from '@/lib/status';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as Speech from 'expo-speech';
import * as WebBrowser from 'expo-web-browser';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button, H1, H2, P, Page, useWide } from '@/components/ui';
import { useRecording } from '@/lib/recordings';
import { loadArtistPage, useFeed } from '@/lib/site';
import { artistSlugOf, findArtwork, forSale, money, useCatalog } from '@/lib/catalog';
import { actions, useStore } from '@/lib/store';
import { colors } from '@/lib/theme';

// The artist, at the bottom of every artwork page: portrait (or a placeholder), biography and statement.
// The words come from the artist's page in the app when they have written one, otherwise from mashouse.studio.
function AboutArtist({ name, slug, portrait }: { name: string; slug: string; portrait?: string }) {
  const page = useFeed(() => (slug ? loadArtistPage(slug) : Promise.resolve(null)), [slug]);
  const profile = useStore((st) => (slug ? st.profiles[slug] : undefined));
  const wide = useWide();
  const [all, setAll] = useState(false);
  const bio = profile?.bio?.trim() || page.data?.text || '';
  const statement = profile?.statement?.trim() || page.data?.statement || '';
  const image = portrait || page.data?.image || '';
  const long = bio.length > 700 && !all;
  return (
    <View style={{ marginTop: 28, paddingTop: 20, borderTopWidth: 1, borderColor: colors.line }}>
      <H2>About the artist</H2>
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 16, alignItems: wide ? 'flex-start' : 'center' }}>
        {image ? (
          <View style={{ width: 160, height: 160, borderRadius: 80, overflow: 'hidden', backgroundColor: '#eee9df' }}>
            <Image source={image} style={{ width: 160, height: 160 }} contentFit="cover" contentPosition="top" accessibilityLabel={`Portrait of ${name}`} />
          </View>
        ) : (
          <View accessibilityLabel="No portrait yet" style={{ width: 160, height: 160, borderRadius: 80, backgroundColor: '#eee9df', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="person" size={84} color="#c9c0b0" />
          </View>
        )}
        <View style={{ flex: 1, alignSelf: 'stretch' }}>
          <Text style={{ fontSize: 20, fontWeight: '700', color: colors.ink, marginBottom: 8 }}>{name}</Text>
          {bio ? (long ? bio.slice(0, bio.lastIndexOf(' ', 600)) + '…' : bio).split(/\n+/).map((para, i) => <View key={i} style={{ marginBottom: 10 }}><P>{para}</P></View>)
            : <P muted>{slug && !page.data && !page.error ? 'Loading…' : 'No biography has been added for this artist yet.'}</P>}
          {long ? <Pressable accessibilityRole="button" onPress={() => setAll(true)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.red, fontWeight: '700', fontSize: 16 }}>Read more</Text></Pressable> : null}
          {statement ? (<><Text style={{ fontSize: 17, fontWeight: '700', color: colors.ink, marginTop: 14, marginBottom: 6 }}>Artist statement</Text><P>{statement}</P></>) : null}
          {slug ? <View style={{ alignItems: 'flex-start', marginTop: 12 }}><Button title={`More about ${name.split(' ')[0]}`} kind="plain" onPress={() => router.push(`/artist/${slug}` as any)} /></View> : null}
        </View>
      </View>
    </View>
  );
}

export default function ArtworkScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const a = findArtwork(useCatalog(), id);
  const status = useStatus(a);
  const admin = useStore((s) => s.session?.role === 'admin');
  const viewing = useStore((s) => s.onView.includes(String(id)));
  const wide = useWide();
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => () => { Speech.stop(); }, []);
  // A recording in a person's voice when there is one; otherwise the phone reads the text.
  const recording = useRecording(String(id));
  const player = useAudioPlayer(recording || null);
  const sound = useAudioPlayerStatus(player);
  useEffect(() => { setAudioModeAsync({ playsInSilentMode: true }).catch(() => {}); }, []);
  if (!a) return <Page><P>This artwork is not in the app.</P></Page>;

  const details = [['Year', a.year], ['Material', a.medium], ['Size', a.size], ['Inventory number', a.inv]].filter(([, v]) => v);
  const listen = () => {
    if (recording) {
      if (sound.playing) { player.pause(); return; }
      if (sound.didJustFinish || (sound.duration && sound.currentTime >= sound.duration - 0.2)) player.seekTo(0);
      player.play(); return;
    }
    if (speaking) { Speech.stop(); setSpeaking(false); return; }
    const text = [`${a.title}${a.artist ? ', by ' + a.artist : ''}.`, a.year, a.medium ? a.medium + '.' : '', a.story].filter(Boolean).join(' ');
    setSpeaking(true);
    Speech.speak(text, { rate: 0.95, onDone: () => setSpeaking(false), onStopped: () => setSpeaking(false), onError: () => setSpeaking(false) });
  };
  const slug = artistSlugOf(a);
  const facts = [a.year, a.medium, a.size].filter(Boolean).join("  ·  ");

  return (
    <Page>
      <Stack.Screen options={{ title: a.inv ? `No. ${a.inv}` : 'Artwork' }} />
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 20 }}>
        <ZoomImage source={a.image} style={{ width: wide ? '50%' : '100%', aspectRatio: 1, backgroundColor: '#eee9df', borderRadius: 10 }}
          label={`${a.title}${a.artist ? ' by ' + a.artist : ''}`} />
        <View style={{ flex: 1 }}>
          {viewing ? <Text style={{ alignSelf: 'flex-start', backgroundColor: colors.red, color: '#fff', fontWeight: '700', fontSize: 14, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, marginBottom: 8, overflow: 'hidden' }}>On view now at Ma’s House</Text> : null}
          <H1>{a.title}</H1>
          {facts ? <Text style={{ fontSize: 16, lineHeight: 23, color: colors.ink, marginTop: -4, marginBottom: 8 }}>{facts}</Text> : null}
          {a.artist ? (
            <Pressable accessibilityRole="link" disabled={!slug} onPress={() => router.push(`/artist/${slug}` as any)}>
              <Text style={{ fontSize: 18, fontWeight: '600', color: slug ? colors.red : colors.ink, marginBottom: status ? 4 : 12 }}>{a.artist}</Text>
            </Pressable>
          ) : null}
          {status ? <Text style={{ fontSize: 15, color: colors.muted, marginBottom: 12 }}>{status}</Text> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
            <Button title={recording ? (sound.playing ? 'Pause' : 'Listen') : speaking ? 'Stop audio' : 'Listen'} kind="plain" onPress={listen} />
            {forSale(a) ? <Button title={`Buy  ${money(a.price)}`} onPress={() => WebBrowser.openBrowserAsync(a.url)} />
              : a.url ? <Button title="View on mashouse.studio" kind="plain" onPress={() => WebBrowser.openBrowserAsync(a.url)} /> : null}
            {admin ? <Button title={viewing ? 'Take off view' : 'Mark as on view'} kind="plain" onPress={() => actions.setOnView(a.id, !viewing)} /> : null}
            {admin ? <Button title="Print label" kind="plain" onPress={() => router.push({ pathname: '/admin/print', params: { id: a.id } } as any)} /> : null}
          </View>
          {a.story ? <P>{a.story}</P> : <P muted>No story has been written for this artwork yet.</P>}
          <View style={{ marginTop: 18, borderTopWidth: 1, borderColor: colors.line }}>
            {details.map(([k, v]) => (
              <View key={k} style={{ flexDirection: 'row', paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.line }}>
                <Text style={{ width: 150, color: colors.muted, fontSize: 15 }}>{k}</Text>
                <Text style={{ flex: 1, color: colors.ink, fontSize: 15, fontWeight: '600' }}>{v}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>
      {a.artist ? <AboutArtist name={a.artist} slug={slug} portrait={a.artistPortrait} /> : null}
    </Page>
  );
}

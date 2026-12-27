import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as Speech from 'expo-speech';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button, H1, P, Page, useWide } from '@/components/ui';
import { artistSlugOf, findArtwork, forSale, money, useCatalog } from '@/lib/catalog';
import { useStore } from '@/lib/store';
import { colors } from '@/lib/theme';

export default function ArtworkScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const a = findArtwork(useCatalog(), id);
  const admin = useStore((s) => s.session?.role === 'admin');
  const wide = useWide();
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => () => { Speech.stop(); }, []);
  if (!a) return <Page><P>This artwork is not in the app.</P></Page>;

  const details = [['Year', a.year], ['Material', a.medium], ['Size', a.size], ['Inventory number', a.inv]].filter(([, v]) => v);
  const listen = () => {
    if (speaking) { Speech.stop(); setSpeaking(false); return; }
    const text = [`${a.title}${a.artist ? ', by ' + a.artist : ''}.`, a.year, a.medium ? a.medium + '.' : '', a.story].filter(Boolean).join(' ');
    setSpeaking(true);
    Speech.speak(text, { rate: 0.95, onDone: () => setSpeaking(false), onStopped: () => setSpeaking(false), onError: () => setSpeaking(false) });
  };
  const slug = artistSlugOf(a);

  return (
    <Page>
      <Stack.Screen options={{ title: a.inv ? `No. ${a.inv}` : 'Artwork' }} />
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 20 }}>
        <Image source={a.image} style={{ width: wide ? '50%' : '100%', aspectRatio: 1, backgroundColor: '#eee9df', borderRadius: 10 }}
          contentFit="contain" accessibilityLabel={`${a.title}${a.artist ? ' by ' + a.artist : ''}`} />
        <View style={{ flex: 1 }}>
          <H1>{a.title}</H1>
          {a.artist ? (
            <Pressable accessibilityRole="link" disabled={!slug} onPress={() => router.push(`/artist/${slug}` as any)}>
              <Text style={{ fontSize: 18, fontWeight: '600', color: slug ? colors.red : colors.ink, marginBottom: 12 }}>{a.artist}</Text>
            </Pressable>
          ) : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
            <Button title={speaking ? 'Stop audio' : 'Listen'} kind="plain" onPress={listen} />
            {forSale(a) ? <Button title={`Buy  ${money(a.price)}`} onPress={() => WebBrowser.openBrowserAsync(a.url)} />
              : a.url ? <Button title="View on mashouse.studio" kind="plain" onPress={() => WebBrowser.openBrowserAsync(a.url)} /> : null}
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
    </Page>
  );
}

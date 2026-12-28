import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Button, H2, P, Page } from '@/components/ui';
import { useStore } from '@/lib/store';
import { listTakes, markTake, takeUrl, type Take } from '@/lib/takes';
import { colors } from '@/lib/theme';

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

// Admin: rough recordings artists have sent about their artworks, waiting to be edited and released.
export default function Recordings() {
  const admin = useStore((s) => s.session?.role === 'admin');
  const [takes, setTakes] = useState<Take[] | null>(null);
  const [error, setError] = useState('');
  const [url, setUrl] = useState('');
  const [current, setCurrent] = useState('');
  const player = useAudioPlayer(url || null);
  const sound = useAudioPlayerStatus(player);
  const refresh = () => listTakes().then(setTakes).catch((e) => setError(e.message));
  useEffect(() => { if (admin) refresh(); }, [admin]);
  useEffect(() => { if (url) player.play(); }, [url]);
  if (!admin) return <Page><P>Only Ma’s House admins can hear artist recordings.</P></Page>;

  const play = async (t: Take) => {
    if (current === t.id) { if (sound.playing) player.pause(); else player.play(); return; }
    try { setCurrent(t.id); setUrl(await takeUrl(t.path)); } catch (e: any) { setError(e.message); }
  };
  const card = (t: Take) => (
    <View key={t.id} style={{ backgroundColor: colors.card, borderRadius: 10, borderWidth: 1, borderColor: colors.line, padding: 14, marginBottom: 10 }}>
      <Text style={{ fontSize: 13, color: colors.muted, fontWeight: '700' }}>{new Date(t.at).toLocaleDateString()}  ·  from {t.by || t.artistSlug}  ·  {clock(t.seconds)}</Text>
      <Text style={{ fontSize: 17, fontWeight: '700', color: colors.ink, marginVertical: 4 }}>{t.title || `Artwork ${t.artworkId}`}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 }}>
        <Button title={current === t.id && sound.playing ? 'Pause' : 'Play'} onPress={() => play(t)} />
        <Button title="Open artwork" kind="plain" onPress={() => router.push(`/artwork/${t.artworkId}` as any)} />
        <Button title={t.status === 'new' ? 'Mark as edited' : 'Move back to waiting'} kind="plain"
          onPress={() => markTake(t.id, t.status === 'new' ? 'done' : 'new').then(refresh).catch((e) => setError(e.message))} />
      </View>
    </View>
  );
  const fresh = (takes || []).filter((t) => t.status === 'new'), done = (takes || []).filter((t) => t.status === 'done');
  return (
    <Page width={720}>
      <P muted>Rough takes artists recorded about their own artworks. They are private. Edit one, publish the finished audio, then mark it as edited.</P>
      {error ? <Text accessibilityRole="alert" style={{ color: colors.red, fontSize: 15, marginVertical: 8 }}>{error}</Text> : null}
      <H2>Waiting to be edited</H2>
      {!takes ? <P muted>Loading…</P> : fresh.length ? fresh.map(card) : <P muted>Nothing waiting.</P>}
      <H2>Edited</H2>
      {done.length ? done.map(card) : <P muted>None yet.</P>}
    </Page>
  );
}

import { CameraView, useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Button, H2, Note, P, Page, Row } from '@/components/ui';
import { findArtwork, useCatalog } from '@/lib/catalog';
import { scanPhoto } from '@/lib/scanPhoto';
import { station, type ScanResult } from '@/lib/station';
import { useStore } from '@/lib/store';
import { colors } from '@/lib/theme';

export default function ScanScreen() {
  const catalog = useCatalog();
  const stationUrl = useStore((s) => s.stationUrl);
  const admin = useStore((s) => s.session?.role === 'admin');
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [photo, setPhoto] = useState('');
  const [result, setResult] = useState<ScanResult | null>(null);

  const identify = async (uri: string) => {
    setBusy(true); setError(''); setResult(null); setPhoto(uri);
    try {
      const img = await ImageManipulator.manipulate(uri).resize({ width: 900 }).renderAsync();
      const saved = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
      scanPhoto.uri = saved.uri; scanPhoto.base64 = saved.base64 || '';
      setResult(await station.identify(scanPhoto.base64));
    } catch (e: any) {
      setError(String(e?.message || e));
    } finally {
      setBusy(false);
    }
  };
  const shoot = async () => {
    const shot = await camera.current?.takePictureAsync({ quality: 0.7 });
    if (shot?.uri) identify(shot.uri);
  };
  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!r.canceled && r.assets[0]) identify(r.assets[0].uri);
  };
  const reset = () => { setPhoto(''); setResult(null); setError(''); };

  if (!stationUrl) {
    return (
      <Page>
        <H2>Scanning works at the house</H2>
        <P>Point your camera at an artwork at Ma’s House and the app tells you its story. Scanning uses the Ma’s House station on the house Wi-Fi.</P>
        <View style={{ marginTop: 14, alignItems: 'flex-start' }}><Button title="Add the station address" onPress={() => router.push('/login' as any)} /></View>
        <Note>Not at the house? Use the number lookup or search on the Art tab.</Note>
      </Page>
    );
  }

  if (photo) {
    const top = result?.matches[0] ? findArtwork(catalog, result.matches[0].id) : undefined;
    const others = (result?.matches.slice(result.result === 'none' ? 0 : 1) || []).map((m) => findArtwork(catalog, m.id)).filter(Boolean).slice(0, 3);
    return (
      <Page width={720}>
        <Image source={photo} style={{ width: '100%', height: 260, borderRadius: 10, backgroundColor: '#222' }} contentFit="contain" accessibilityLabel="Your photo" />
        {busy ? <View style={{ padding: 24, alignItems: 'center' }}><ActivityIndicator color={colors.red} /><P muted>Looking for this artwork…</P></View> : null}
        {error ? <Note tone="warn">{error}</Note> : null}
        {result && result.result !== 'none' && top ? (
          <>
            <H2>{result.result === 'match' ? 'This looks like' : 'This might be'}</H2>
            <Row title={top.title} sub={[top.artist, top.inv && `No. ${top.inv}`].filter(Boolean).join('  ·  ')} image={top.thumb}
              onPress={() => router.push(`/artwork/${top.id}` as any)} right={<Text style={{ color: colors.red, fontWeight: '700' }}>Open</Text>} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginVertical: 6 }}>
              <Button title="See its story" onPress={() => router.push(`/artwork/${top.id}` as any)} />
              {admin ? <Button title="Print label" kind="plain" onPress={() => router.push({ pathname: '/admin/print', params: { id: top.id } } as any)} /> : null}
            </View>
          </>
        ) : null}
        {result?.result === 'none' ? (
          <>
            <H2>No record found for this one</H2>
            <P muted>Nothing in the inventory looks like this photo. Try again closer and straight on, with the whole artwork in view.</P>
          </>
        ) : null}
        {result && others.length ? (
          <>
            <H2>{result.result === 'none' ? 'Closest in the inventory' : 'Not it? Other possibilities'}</H2>
            {others.map((o) => <Row key={o!.id} title={o!.title} sub={[o!.artist, o!.inv && `No. ${o!.inv}`].filter(Boolean).join('  ·  ')} image={o!.thumb}
              onPress={() => router.push(`/artwork/${o!.id}` as any)} />)}
          </>
        ) : null}
        {result && admin ? (
          <View style={{ marginTop: 12, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, gap: 10, alignItems: 'flex-start' }}>
            <Text style={{ fontWeight: '700', fontSize: 15, color: colors.ink }}>Admin</Text>
            <P muted>{result.result === 'none' ? 'This artwork has no record yet.' : 'If none of these is right, the artwork may have no record yet.'}</P>
            <Button title="Add this artwork to Airtable" kind={result.result === 'none' ? 'primary' : 'plain'} onPress={() => router.push('/admin/add' as any)} />
          </View>
        ) : null}
        <View style={{ marginTop: 18, alignItems: 'flex-start' }}><Button title="Scan another" kind="plain" onPress={reset} /></View>
      </Page>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#111' }}>
      {permission?.granted ? (
        <CameraView ref={camera} style={{ flex: 1 }} facing="back" />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 }}>
          <Text style={{ color: '#fff', fontSize: 17, textAlign: 'center', lineHeight: 24 }}>
            Allow the camera to scan artworks, or choose a photo you already took.
          </Text>
          {permission && !permission.granted && permission.canAskAgain !== false ? <Button title="Allow camera" onPress={requestPermission} /> : null}
        </View>
      )}
      <View style={{ padding: 16, gap: 10, backgroundColor: '#111' }}>
        <Text style={{ color: '#ddd', textAlign: 'center', fontSize: 15 }}>Stand in front of the artwork and fit all of it in the picture.</Text>
        <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'center' }}>
          {permission?.granted ? <Button title="Scan artwork" onPress={shoot} style={{ minWidth: 170 }} /> : null}
          <Button title="Choose a photo" kind="plain" onPress={pick} />
        </View>
      </View>
    </View>
  );
}

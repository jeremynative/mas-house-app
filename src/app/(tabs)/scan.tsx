import { CameraView, useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Button, H2, Note, P, Page, Row } from '@/components/ui';
import { findArtwork, useCatalog } from '@/lib/catalog';
import { scanPhoto } from '@/lib/scanPhoto';
import { station, type ScanResult } from '@/lib/station';
import { stationAddress, useStore } from '@/lib/store';
import { colors } from '@/lib/theme';

// The on-screen frame, as a share of the camera area.
const GUIDE = { w: 0.86, h: 0.7 };

export default function ScanScreen() {
  const catalog = useCatalog();
  const stationUrl = useStore(stationAddress);
  const [reach, setReach] = useState<'checking' | 'ok' | 'away'>('checking');
  // Each time the Scan tab is opened, check quietly whether the house station can be reached.
  const check = useCallback(() => {
    if (!stationUrl) return;
    setReach('checking');
    station.health().then(() => setReach('ok')).catch(() => setReach('away'));
  }, [stationUrl]);
  useFocusEffect(check);
  const admin = useStore((s) => s.session?.role === 'admin');
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [photo, setPhoto] = useState('');
  const [result, setResult] = useState<ScanResult | null>(null);

  const [view, setView] = useState({ w: 0, h: 0 });
  const [torch, setTorch] = useState(false);
  // framed: the photo came from the camera, so keep only what was inside the on-screen frame.
  const identify = async (uri: string, framed = false) => {
    setBusy(true); setError(''); setResult(null); setPhoto(uri);
    try {
      let img = await ImageManipulator.manipulate(uri).resize({ width: 1200 }).renderAsync();
      if (framed && view.w && view.h) {
        // The camera preview fills the screen area by cropping the photo's edges; work out which part of
        // the photo the frame covered, plus a little extra all round.
        const scale = Math.max(view.w / img.width, view.h / img.height);
        const w = Math.min(img.width, Math.round((view.w * GUIDE.w * 1.1) / scale));
        const h = Math.min(img.height, Math.round((view.h * GUIDE.h * 1.1) / scale));
        const whole = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.9 });
        img = await ImageManipulator.manipulate(whole.uri)
          .crop({ originX: Math.round((img.width - w) / 2), originY: Math.round((img.height - h) / 2), width: w, height: h }).renderAsync();
        setPhoto((await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 })).uri);
      }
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
    const shot = await camera.current?.takePictureAsync({ quality: 0.7, shutterSound: false });
    setTorch(false);
    if (shot?.uri) identify(shot.uri, true);
  };
  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!r.canceled && r.assets[0]) identify(r.assets[0].uri);
  };
  const reset = () => { setPhoto(''); setResult(null); setError(''); };
  // Pressing Scan in the bottom bar while a result is showing goes back to the camera.
  const navigation = useNavigation();
  useEffect(() => navigation.addListener('tabPress' as any, reset), [navigation]);

  if (!stationUrl) {
    return (
      <Page>
        <H2>Scanning is not switched on yet</H2>
        <P>When it is, you point your camera at an artwork at Ma’s House and the app tells you its story.</P>
        <Note>For now, type the number on an artwork’s label on the Art tab.</Note>
        {admin ? <View style={{ marginTop: 14, alignItems: 'flex-start' }}><Button title="Set up the station" onPress={() => router.push('/login' as any)} /></View> : null}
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
        {error ? (
          <>
            <Note tone="warn">{error}</Note>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              <Button title="Try again" onPress={() => identify(photo)} />
              <Button title="Look up by number" kind="plain" onPress={() => router.push('/' as any)} />
            </View>
          </>
        ) : null}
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
        <View style={{ flex: 1 }} onLayout={(e) => setView({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
          <CameraView ref={camera} style={{ flex: 1 }} facing="back" enableTorch={torch} />
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: `${GUIDE.w * 100}%`, height: `${GUIDE.h * 100}%`, borderWidth: 3, borderColor: 'rgba(255,255,255,0.9)', borderRadius: 14 }} />
          </View>
        </View>
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 }}>
          <Text style={{ color: '#fff', fontSize: 17, textAlign: 'center', lineHeight: 24 }}>
            Allow the camera to scan artworks, or choose a photo you already took.
          </Text>
          {permission && !permission.granted && permission.canAskAgain !== false ? <Button title="Allow camera" onPress={requestPermission} /> : null}
        </View>
      )}
      <View style={{ padding: 16, gap: 10, backgroundColor: '#111' }}>
        {reach === 'away' ? (
          <View style={{ backgroundColor: '#3a2a12', borderRadius: 10, padding: 12, gap: 10 }}>
            <Text style={{ color: '#fff', fontSize: 15, lineHeight: 21 }}>The scanner at Ma’s House is not answering right now. Check your connection and press Try again, or use the number on the label.</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="Try again" onPress={check} />
              <Button title="Look up by number" kind="plain" onPress={() => router.push('/' as any)} />
            </View>
          </View>
        ) : (
          <Text style={{ color: '#ddd', textAlign: 'center', fontSize: 15 }}>Stand in front of the artwork and fit all of it inside the frame.</Text>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly', paddingTop: 4 }}>
          <Side icon="images-outline" label="Photos" onPress={pick} />
          {permission?.granted ? (
            <Pressable onPress={shoot} accessibilityRole="button" accessibilityLabel="Scan artwork"
              style={({ pressed }) => ({ width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
              <View style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: colors.red, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="scan" size={28} color="#fff" />
              </View>
            </Pressable>
          ) : <View style={{ width: 76 }} />}
          {permission?.granted ? <Side icon={torch ? 'flashlight' : 'flashlight-outline'} label={torch ? 'Light on' : 'Light'} onPress={() => setTorch((t) => !t)} /> : <View style={{ width: 64 }} />}
        </View>
      </View>
    </View>
  );
}


function Side({ icon, label, onPress }: { icon: any; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={8}
      style={({ pressed }) => ({ width: 64, alignItems: 'center', gap: 4, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: '#2a2a2a', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={24} color="#fff" />
      </View>
      <Text style={{ color: '#ddd', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

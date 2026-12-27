import { Image } from 'expo-image';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Button, Chip, Field, H2, Note, P, Page } from '@/components/ui';
import { useCatalog } from '@/lib/catalog';
import { scanPhoto } from '@/lib/scanPhoto';
import { station } from '@/lib/station';
import { useStore } from '@/lib/store';

export default function AddArtwork() {
  const admin = useStore((s) => s.session?.role === 'admin');
  const catalog = useCatalog();
  const [f, setF] = useState({ title: '', artist: '', year: '', medium: '', heightIn: '', widthIn: '', notes: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ inventoryNumber: number | null; airtableUrl: string } | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const artists = useMemo(() => Array.from(new Set(catalog.map((a) => a.artist).filter(Boolean))).sort(), [catalog]);
  const suggestions = f.artist.length >= 2 && !artists.includes(f.artist)
    ? artists.filter((n) => n.toLowerCase().includes(f.artist.toLowerCase())).slice(0, 5) : [];

  if (!admin) return <Page><P>Only Ma’s House admins can add artworks.</P></Page>;

  const save = async () => {
    setBusy(true); setError('');
    try {
      setDone(await station.addArtwork({ ...f, image: scanPhoto.base64 }));
    } catch (e: any) { setError(String(e?.message || e)); } finally { setBusy(false); }
  };

  if (done) {
    const size = f.heightIn && f.widthIn ? `${f.heightIn} x ${f.widthIn} inches` : '';
    const lines = [f.artist, [f.title, f.year].filter(Boolean).join(', '), f.medium, size,
      done.inventoryNumber != null ? `Inventory Number: ${done.inventoryNumber}` : ''].filter(Boolean);
    return (
      <Page width={720}>
        <Note tone="good">Added to Airtable{done.inventoryNumber != null ? ` as inventory number ${done.inventoryNumber}` : ''}.</Note>
        <P muted>Status, price, exhibition and description are blank. Set them in Airtable.</P>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
          <Button title="Print its label" onPress={() => router.replace({ pathname: '/admin/print', params: { lines: JSON.stringify(lines) } } as any)} />
          <Button title="Open in Airtable" kind="plain" onPress={() => WebBrowser.openBrowserAsync(done.airtableUrl)} />
        </View>
      </Page>
    );
  }

  return (
    <Page width={720}>
      {scanPhoto.uri ? <Image source={scanPhoto.uri} style={{ width: '100%', height: 220, borderRadius: 10, backgroundColor: '#222', marginBottom: 14 }} contentFit="contain" accessibilityLabel="Photo for the new record" />
        : <Note tone="warn">No scan photo. The record will be made without an image.</Note>}
      <Note>This makes a new record in the Artwork Inventory table. A record with an image, title and artist shows up in the online store within a few minutes, so add only works that should be listed, or set its status in Airtable right after.</Note>
      <H2>Artwork details</H2>
      <Field label="Title" value={f.title} onChangeText={set('title')} />
      <Field label="Artist" value={f.artist} onChangeText={set('artist')} hint="Use the artist’s name exactly as in Airtable to link the existing artist record." autoCapitalize="words" />
      {suggestions.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: -6, marginBottom: 14 }}>
        {suggestions.map((n) => <Chip key={n} label={n} onPress={() => set('artist')(n)} />)}</View> : null}
      <Field label="Year" value={f.year} onChangeText={set('year')} keyboardType="number-pad" />
      <Field label="Material" value={f.medium} onChangeText={set('medium')} />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}><Field label="Height (inches)" value={f.heightIn} onChangeText={set('heightIn')} keyboardType="decimal-pad" /></View>
        <View style={{ flex: 1 }}><Field label="Length (inches)" value={f.widthIn} onChangeText={set('widthIn')} keyboardType="decimal-pad" /></View>
      </View>
      <Field label="Notes (staff only)" value={f.notes} onChangeText={set('notes')} multiline />
      {error ? <Note tone="warn">{error}</Note> : null}
      <Button title="Add to Airtable" onPress={save} busy={busy} disabled={!f.title.trim() || !f.artist.trim()} />
    </Page>
  );
}

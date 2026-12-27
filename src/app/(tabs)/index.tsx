import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { ArtworkCard, Button, Chip, Grid, Note, P, Page, s } from '@/components/ui';
import { forSale, search, useCatalog } from '@/lib/catalog';
import { colors } from '@/lib/theme';

export default function ArtScreen() {
  const catalog = useCatalog();
  const [q, setQ] = useState('');
  const [number, setNumber] = useState('');
  const [filter, setFilter] = useState<'all' | 'sale'>('all');
  const [missing, setMissing] = useState('');
  const artworks = useMemo(() => catalog.filter((a) => a.kind === 'artwork'), [catalog]);
  const shown = useMemo(() => search(artworks, q).filter((a) => filter === 'all' || forSale(a)), [artworks, q, filter]);

  const lookUp = () => {
    const n = number.trim().replace(/^0+/, '');
    if (!n) return;
    const hit = artworks.find((a) => a.inv === n);
    if (hit) { setMissing(''); setNumber(''); router.push(`/artwork/${hit.id}` as any); } else setMissing(n);
  };

  return (
    <Page>
      <View style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 14, marginBottom: 16 }}>
        <Text style={s.label}>Look up by number</Text>
        <P muted>Type the inventory number on the label next to an artwork.</P>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
          <TextInput accessibilityLabel="Inventory number" value={number} onChangeText={(t) => setNumber(t.replace(/\D/g, ''))}
            keyboardType="number-pad" returnKeyType="search" onSubmitEditing={lookUp} placeholder="e.g. 546" placeholderTextColor="#a39c90"
            style={[s.input, { flex: 1, fontSize: 22, fontWeight: '700', maxWidth: 220 }]} />
          <Button title="Look up" onPress={lookUp} disabled={!number} />
        </View>
        {missing ? <Note tone="warn">No artwork with number {missing} is in the app yet.</Note> : null}
      </View>

      <TextInput accessibilityLabel="Search artworks" value={q} onChangeText={setQ} placeholder="Search title, artist, material"
        placeholderTextColor="#a39c90" style={[s.input, { marginBottom: 10 }]} clearButtonMode="while-editing" />
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14, alignItems: 'center' }}>
        <Chip label="All artworks" on={filter === 'all'} onPress={() => setFilter('all')} />
        <Chip label="For sale" on={filter === 'sale'} onPress={() => setFilter('sale')} />
        <Text style={{ color: colors.muted, marginLeft: 'auto' }}>{shown.length} of {artworks.length}</Text>
      </View>
      {shown.length ? <Grid items={shown} render={(a) => <ArtworkCard a={a} />} /> : <P muted>Nothing matches that search.</P>}
    </Page>
  );
}

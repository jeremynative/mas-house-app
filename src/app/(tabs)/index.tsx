import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Keyboard, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { ArtworkCard, Button, Chip, Grid, Note, P, Page, SearchBox, s } from '@/components/ui';
import { forSale, search, SORTS, sortArtworks, suggest, useCatalog, type SortKey, type Suggestion } from '@/lib/catalog';
import { useStore } from '@/lib/store';
import { colors } from '@/lib/theme';

export default function ArtScreen() {
  const catalog = useCatalog();
  const [q, setQ] = useState('');
  const [number, setNumber] = useState('');
  const [filter, setFilter] = useState<'all' | 'sale' | 'view'>('all');
  const [missing, setMissing] = useState('');
  const [sort, setSort] = useState<SortKey>('added');
  const onView = useStore((st) => st.onView);
  const [open, setOpen] = useState(false);   // suggestions show while typing, and close once one is chosen
  const artworks = useMemo(() => catalog.filter((a) => a.kind === 'artwork'), [catalog]);
  const shown = useMemo(() => sortArtworks(search(artworks, q).filter((a) => filter === 'all' || (filter === 'view' ? onView.includes(a.id) : forSale(a))), sort), [artworks, q, filter, sort, onView]);

  const ideas = useMemo(() => (open ? suggest(artworks, q) : []), [open, artworks, q]);
  const choose = (x: Suggestion) => {
    setOpen(false); Keyboard.dismiss();
    if (x.kind === 'artwork' && x.id) router.push(`/artwork/${x.id}` as any); else setQ(x.text);
  };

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
            style={[s.input, { flex: 1, minWidth: 0, fontSize: 22, fontWeight: '700', maxWidth: 220 }]} />
          <Button title="Look up" onPress={lookUp} disabled={!number} />
        </View>
        {missing ? <Note tone="warn">No artwork with number {missing} is in the app yet.</Note> : null}
      </View>

      <SearchBox label="Search artworks" value={q} onChangeText={(t) => { setQ(t); setOpen(!!t); }} placeholder="Search title, artist, material"
        style={{ marginBottom: ideas.length ? 0 : 10 }} onSubmitEditing={() => setOpen(false)} />
      {ideas.length ? (
        <View accessibilityLabel="Suggestions" style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: 10, marginTop: 4, marginBottom: 10, overflow: 'hidden' }}>
          {ideas.map((x, i) => (
            <Pressable key={x.kind + (x.id || x.text)} accessibilityRole="button" accessibilityLabel={`${x.text}, ${x.sub}`} onPress={() => choose(x)}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, minHeight: 52, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line, backgroundColor: pressed ? '#f3ede4' : undefined })}>
              <Ionicons name={x.kind === 'artist' ? 'person-outline' : x.kind === 'artwork' ? 'image-outline' : 'color-palette-outline'} size={20} color={colors.muted} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontWeight: '600', color: colors.ink }} numberOfLines={1}>{x.text}</Text>
                <Text style={{ fontSize: 13, color: colors.muted }} numberOfLines={1}>{x.sub}</Text>
              </View>
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <Chip label="All artworks" on={filter === 'all'} onPress={() => setFilter('all')} />
        <Chip label="On view now" on={filter === 'view'} onPress={() => setFilter('view')} />
        <Chip label="For sale" on={filter === 'sale'} onPress={() => setFilter('sale')} />
        <Text style={{ color: colors.muted, marginLeft: 'auto' }}>{shown.length} of {artworks.length}</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginBottom: 14 }}
        contentContainerStyle={{ gap: 8, alignItems: 'center' }} accessibilityLabel="Sort artworks">
        <Text style={{ color: colors.muted, fontSize: 15 }}>Sort</Text>
        {SORTS.map(([k, label]) => <Chip key={k} label={label} on={sort === k} onPress={() => setSort(k)} />)}
      </ScrollView>
      {shown.length ? <Grid items={shown} render={(a) => <ArtworkCard a={a} />} /> : <P muted>Nothing matches that search.</P>}
    </Page>
  );
}

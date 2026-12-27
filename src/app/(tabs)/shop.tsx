import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { ArtworkCard, Chip, Grid, P, Page } from '@/components/ui';
import { forSale, useCatalog } from '@/lib/catalog';

export default function ShopScreen() {
  const catalog = useCatalog();
  const [cat, setCat] = useState('All');
  const items = useMemo(() => catalog.filter(forSale), [catalog]);
  const cats = useMemo(() => ['All', ...Array.from(new Set(items.map((i) => (i.kind === 'artwork' ? 'Artwork' : i.category || 'Merch'))))], [items]);
  const shown = items.filter((i) => cat === 'All' || (i.kind === 'artwork' ? 'Artwork' : i.category || 'Merch') === cat);
  return (
    <Page>
      <P muted>Every purchase supports Ma’s House and the artists. Checkout happens securely on mashouse.studio.</P>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 14 }}>
        {cats.map((c) => <Chip key={c} label={c} on={cat === c} onPress={() => setCat(c)} />)}
      </View>
      <Grid items={shown} render={(a) => <ArtworkCard a={a} />} />
    </Page>
  );
}

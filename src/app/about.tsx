import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { View } from 'react-native';
import { Button, H1, Loading, P, Page } from '@/components/ui';
import { loadSitePage, useFeed } from '@/lib/site';

// The About page of mashouse.studio, shown inside the app.
export default function AboutScreen() {
  const { data, error } = useFeed(() => loadSitePage('about'));
  if (!data) return <Page><Loading error={error} /></Page>;
  return (
    <Page width={760}>
      <View style={{ alignItems: 'center', marginBottom: 8 }}>
        <Image source={require('../../assets/logo-header.png')} style={{ width: 150, height: 90 }} contentFit="contain" accessibilityLabel="Ma’s House logo" />
      </View>
      <H1>About Ma’s House</H1>
      {data.image ? <Image source={data.image} style={{ width: '100%', aspectRatio: 1.5, borderRadius: 10, backgroundColor: '#ddd', marginBottom: 12 }} contentFit="cover" accessibilityLabel={data.imageAlt || 'Ma’s House'} /> : null}
      {data.text.split(/\n\n+/).map((para, i) => <View key={i} style={{ marginBottom: 12 }}><P>{para}</P></View>)}
      <View style={{ alignItems: 'flex-start', marginTop: 6 }}>
        <Button title="Open on mashouse.studio" kind="plain" onPress={() => WebBrowser.openBrowserAsync(data.link)} />
      </View>
    </Page>
  );
}

import * as Linking from 'expo-linking';
import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { actions } from '@/lib/store';
import { colors } from '@/lib/theme';

// mashouse.studio refuses images requested from other websites; on the web, do not send the page address with image requests.
if (Platform.OS === 'web' && typeof document !== 'undefined' && !document.querySelector('meta[name=referrer]')) {
  const meta = document.createElement('meta');
  meta.name = 'referrer'; meta.content = 'no-referrer';
  document.head.appendChild(meta);
}

export default function RootLayout() {
  const url = Linking.useURL();
  useEffect(() => { if (url && Platform.OS !== 'web') actions.openedLink(url); }, [url]);
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="light" />
      <Stack screenOptions={{
        headerStyle: { backgroundColor: colors.red }, headerTintColor: '#fff',
        headerTitleStyle: { fontWeight: '700' }, headerBackTitle: 'Back', contentStyle: { backgroundColor: colors.paper },
      }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: "Ma's House" }} />
        <Stack.Screen name="artwork/[id]" options={{ title: 'Artwork' }} />
        <Stack.Screen name="artist/[slug]" options={{ title: 'Artist' }} />
        <Stack.Screen name="chat/[id]" options={{ title: 'Chat' }} />
        <Stack.Screen name="about" options={{ title: 'About' }} />
        <Stack.Screen name="login" options={{ title: 'Account' }} />
        <Stack.Screen name="submit" options={{ title: 'Share a show or news' }} />
        <Stack.Screen name="admin/add" options={{ title: 'Add to Airtable' }} />
        <Stack.Screen name="admin/print" options={{ title: 'Print label' }} />
        <Stack.Screen name="admin/people" options={{ title: 'People and roles' }} />
        <Stack.Screen name="admin/review" options={{ title: 'Alumni submissions' }} />
        <Stack.Screen name="admin/recordings" options={{ title: 'Artist recordings' }} />
      </Stack>
    </GestureHandlerRootView>
  );
}

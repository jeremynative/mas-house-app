import { Ionicons } from '@expo/vector-icons';
import { router, Tabs } from 'expo-router';
import { Image } from 'expo-image';
import { Pressable, Text, View } from 'react-native';
import { useWide } from '@/components/ui';
import { useStore } from '@/lib/store';
import { colors } from '@/lib/theme';

function AccountButton() {
  const session = useStore((s) => s.session);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={session ? `Account: ${session.name}` : 'Sign in'}
      onPress={() => router.push('/login' as any)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, minHeight: 44 }}>
      <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15 }}>{session ? session.name.split(' ')[0] : 'Sign in'}</Text>
      <Ionicons name="person-circle-outline" size={26} color="#fff" />
    </Pressable>
  );
}

// The logo and name in the header; pressing either opens the About page.
function HomeTitle({ children }: { children?: string }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel="About Ma’s House" onPress={() => router.push('/about' as any)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
      <View style={{ backgroundColor: '#fff', borderRadius: 8, paddingHorizontal: 5, paddingVertical: 4 }}>
        <Image source={require('../../../assets/logo-header.png')} style={{ width: 44, height: 26 }} contentFit="contain" />
      </View>
      <Text style={{ color: '#fff', fontWeight: '800', fontSize: 20 }} numberOfLines={1}>{children === 'Art' || !children ? 'Ma’s House' : children}</Text>
    </Pressable>
  );
}

const icon = (name: keyof typeof Ionicons.glyphMap) => ({ color, size }: { color: any; size: number }) => <Ionicons name={name} size={size} color={color} />;

export default function TabsLayout() {
  const wide = useWide();
  return (
    <Tabs screenOptions={{
      headerStyle: { backgroundColor: colors.red }, headerTintColor: '#fff', headerTitleStyle: { fontWeight: '800' },
      headerRight: () => <AccountButton />, headerTitleAlign: 'left',
      headerTitle: ({ children }) => <HomeTitle>{children}</HomeTitle>,
      tabBarActiveTintColor: colors.red, tabBarActiveBackgroundColor: wide ? '#f7e9e8' : undefined, tabBarInactiveTintColor: colors.muted,
      tabBarPosition: wide ? 'left' : 'bottom',
      tabBarLabelStyle: { fontSize: wide ? 15 : 12, fontWeight: '600' },
      tabBarStyle: wide ? { width: 220, backgroundColor: '#fff' } : { backgroundColor: '#fff' },
    }}>
      <Tabs.Screen name="index" options={{ title: 'Art', tabBarIcon: icon('images-outline') }} />
      <Tabs.Screen name="scan" options={{ title: 'Scan', headerTitle: 'Scan an artwork', tabBarIcon: icon('scan-outline') }} />
      <Tabs.Screen name="community" options={{ title: 'Chat', headerTitle: 'Community', tabBarIcon: icon('chatbubbles-outline') }} />
      <Tabs.Screen name="artists" options={{ title: 'Artists', headerTitle: 'Artists, shows and news', tabBarIcon: icon('people-outline') }} />
      <Tabs.Screen name="shop" options={{ title: 'Shop', tabBarIcon: icon('bag-handle-outline') }} />
    </Tabs>
  );
}

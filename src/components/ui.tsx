import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Link, router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View,
  type StyleProp, type TextInputProps, type ViewStyle,
} from 'react-native';
import { forSale, money } from '@/lib/catalog';
import { actions, useStore } from '@/lib/store';
import { colors, WIDE } from '@/lib/theme';
import type { Artwork } from '@/lib/types';

export const useWide = () => useWindowDimensions().width >= WIDE;

// Page body: full width on phones, a centred column on desktop.
export function Page({ children, scroll = true, width = 1100, style }: { children: ReactNode; scroll?: boolean; width?: number; style?: StyleProp<ViewStyle> }) {
  const inner = <View style={[{ width: '100%', maxWidth: width, alignSelf: 'center', padding: 16 }, !scroll && { flex: 1 }, style]}><ErrorBar />{children}</View>;
  if (!scroll) return <View style={s.page}>{inner}</View>;
  return <ScrollView style={s.page} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 32 }}>{inner}</ScrollView>;
}

export const H1 = ({ children }: { children: ReactNode }) => <Text accessibilityRole="header" style={s.h1}>{children}</Text>;
export const H2 = ({ children }: { children: ReactNode }) => <Text accessibilityRole="header" style={s.h2}>{children}</Text>;
export const P = ({ children, muted }: { children: ReactNode; muted?: boolean }) => <Text style={[s.p, muted && { color: colors.muted }]}>{children}</Text>;

export function Button({ title, onPress, kind = 'primary', disabled, busy, style }: {
  title: string; onPress?: () => void; kind?: 'primary' | 'plain' | 'danger'; disabled?: boolean; busy?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const primary = kind === 'primary';
  return (
    <Pressable accessibilityRole="button" disabled={disabled || busy} onPress={onPress}
      style={({ pressed }) => [s.btn, primary ? s.btnPrimary : s.btnPlain, (disabled || busy) && { opacity: 0.5 }, pressed && { opacity: 0.8 }, style]}>
      {busy ? <ActivityIndicator color={primary ? '#fff' : colors.red} /> :
        <Text style={[s.btnText, { color: primary ? '#fff' : kind === 'danger' ? colors.red : colors.ink }]}>{title}</Text>}
    </Pressable>
  );
}

export function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress?: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={onPress} style={[s.chip, on && s.chipOn]}>
      <Text style={[s.chipText, on && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, hint, ...rest }: TextInputProps & { label: string; hint?: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor="#a39c90" {...rest}
        style={[s.input, rest.multiline && { minHeight: 110, textAlignVertical: 'top' }, rest.style]} />
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}

// A search box with an X at the far right that clears it whenever it holds text.
export function SearchBox({ value, onChangeText, label, style, ...rest }: TextInputProps & { value: string; onChangeText: (t: string) => void; label: string }) {
  return (
    <View style={[{ justifyContent: 'center' }, style]}>
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholderTextColor="#a39c90" autoCorrect={false}
        returnKeyType="search" {...rest} style={[s.input, { paddingRight: 48 }]} />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => onChangeText('')} hitSlop={6}
          style={{ position: 'absolute', right: 2, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="close-circle" size={22} color={colors.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

export const Note = ({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' | 'good' }) => (
  <View style={[s.note, tone === 'warn' && { backgroundColor: '#fdf0ef', borderColor: '#efc5c2' }, tone === 'good' && { backgroundColor: '#edf6f0', borderColor: '#bfdccb' }]}>
    <Text style={s.p}>{children}</Text>
  </View>
);

export const Loading = ({ error }: { error?: string }) =>
  error ? <Note tone="warn">{error}</Note> : <ActivityIndicator style={{ margin: 32 }} color={colors.red} />;

export function Grid<T>({ items, render, min = 160 }: { items: T[]; render: (item: T) => ReactNode; min?: number }) {
  const [usable, setUsable] = useState(0);
  const [limit, setLimit] = useState(36); // pictures load in batches, not all at once
  const cols = Math.max(2, Math.floor((usable + 12) / (min + 12)));
  const w = Math.floor((usable - (cols - 1) * 12) / cols) - 1;
  return (
    <View onLayout={(e) => setUsable(e.nativeEvent.layout.width)}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {usable ? items.slice(0, limit).map((it, i) => <View key={i} style={{ width: w }}>{render(it)}</View>) : null}
      </View>
      {items.length > limit ? <Button title={`Show more (${items.length - limit} more)`} kind="plain" onPress={() => setLimit(limit + 60)} style={{ marginTop: 16, alignSelf: 'center' }} /> : null}
    </View>
  );
}

export function ArtworkCard({ a }: { a: Artwork }) {
  return (
    <Link href={`/artwork/${a.id}` as any} asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={`${a.title}${a.artist ? ' by ' + a.artist : ''}`} style={s.card}>
        <Image source={a.thumb || a.image} style={s.cardImg} contentFit="cover" />
        <View style={{ padding: 10 }}>
          <Text numberOfLines={2} style={s.cardTitle}>{a.title}{a.year ? <Text style={{ fontWeight: "400" }}>, {a.year}</Text> : null}</Text>
          {a.artist ? <Text numberOfLines={1} style={s.cardSub}>{a.artist}</Text> : null}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
            <Text style={s.cardMeta}>{a.inv ? `No. ${a.inv}` : ''}</Text>
            <Text style={[s.cardMeta, { color: colors.ink }]}>{forSale(a) ? money(a.price) : ''}</Text>
          </View>
        </View>
      </Pressable>
    </Link>
  );
}

export function Row({ title, sub, right, onPress, image }: { title: string; sub?: string; right?: ReactNode; onPress?: () => void; image?: string }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.row, pressed && { backgroundColor: '#f3efe6' }]}>
      {image !== undefined ? <Image source={image || undefined} style={s.rowImg} contentFit="cover" /> : null}
      <View style={{ flex: 1 }}>
        <Text style={s.rowTitle}>{title}</Text>
        {sub ? <Text numberOfLines={2} style={s.cardSub}>{sub}</Text> : null}
      </View>
      {right}
    </Pressable>
  );
}

export function SignInPrompt({ what }: { what: string }) {
  return (
    <View style={{ alignItems: 'flex-start', gap: 12, paddingVertical: 8 }}>
      <P>Sign in to {what}.</P>
      <Button title="Sign in" onPress={() => router.push('/login' as any)} />
    </View>
  );
}

export const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.paper },
  h1: { fontSize: 26, fontWeight: '800', color: colors.ink, marginBottom: 10 },
  h2: { fontSize: 18, fontWeight: '700', color: colors.ink, marginTop: 20, marginBottom: 8 },
  p: { fontSize: 16, lineHeight: 23, color: colors.ink },
  btn: { minHeight: 46, paddingHorizontal: 18, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  btnPrimary: { backgroundColor: colors.red },
  btnPlain: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  btnText: { fontSize: 16, fontWeight: '700' },
  chip: { paddingHorizontal: 14, minHeight: 36, justifyContent: 'center', borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.ink },
  label: { fontSize: 14, fontWeight: '700', color: colors.ink, marginBottom: 6 },
  hint: { fontSize: 13, color: colors.muted, marginTop: 4 },
  input: { borderWidth: 1, borderColor: '#cfc7b8', borderRadius: 8, backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, color: colors.ink },
  note: { borderWidth: 1, borderColor: '#e6dcae', backgroundColor: '#fdf8e1', borderRadius: 8, padding: 12, marginVertical: 8 },
  card: { backgroundColor: colors.card, borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: colors.line },
  cardImg: { width: '100%', aspectRatio: 1, backgroundColor: '#eee9df' },
  cardTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  cardSub: { fontSize: 14, color: colors.muted, marginTop: 2 },
  cardMeta: { fontSize: 13, color: colors.muted, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 12, backgroundColor: colors.card, borderRadius: 10, borderWidth: 1, borderColor: colors.line, marginBottom: 8 },
  rowImg: { width: 56, height: 56, borderRadius: 6, backgroundColor: '#eee9df' },
  rowTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
});

// Shows the last problem talking to the hosted backend, on whatever page is open.
function ErrorBar() {
  const error = useStore((st) => st.error);
  if (!error) return null;
  return <Pressable onPress={() => actions.clearError()} accessibilityRole="button"><Note tone="warn">{error}  (Tap to dismiss.)</Note></Pressable>;
}

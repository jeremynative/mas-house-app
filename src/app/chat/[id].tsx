import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { Button, P, Page, s, SignInPrompt } from '@/components/ui';
import { niceDate } from '@/lib/site';
import { removeMessage, reportedMessages, reportMessage, setHidden, useHidden } from '@/lib/safety';
import { actions, canSee, hosted, postsAsHouse, useStore } from '@/lib/store';
import { colors } from '@/lib/theme';

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const session = useStore((st) => st.session);
  const asHouse = useStore(postsAsHouse);
  const channel = useStore((st) => st.channels.find((c) => c.id === id));
  const all = useStore((st) => st.messages);
  const hiddenPeople = useHidden();
  const [gone, setGone] = useState<string[]>([]);
  const messages = all.filter((m) => m.channelId === id && !gone.includes(m.id) && !(m.authorId && hiddenPeople.has(m.authorId)));
  const hiddenHere = all.some((m) => m.channelId === id && m.authorId && hiddenPeople.has(m.authorId));
  const [open, setOpen] = useState('');
  const [note, setNote] = useState('');
  const [reported, setReported] = useState<Record<string, number>>({});
  const isAdmin = session?.role === 'admin';
  useEffect(() => { if (hosted && isAdmin) reportedMessages().then(setReported).catch(() => {}); }, [isAdmin, id]);
  const [text, setText] = useState('');
  const list = useRef<FlatList>(null);
  useEffect(() => { if (id) actions.markRead(id); }, [id, messages.length]);

  if (!session) return <Page><SignInPrompt what="join the chat" /></Page>;
  if (!channel || !canSee(channel, session) || (channel.kind === 'visit' && session.role === 'visitor')) return <Page><P>This room is not open to you.</P></Page>;
  const visit = channel.kind === 'visit';
  const canArchive = visit && (session.role === 'admin' || (channel.mine ?? channel.createdBy === session.name));
  const send = () => { actions.send(channel.id, text); setText(''); };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.paper }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen options={{ title: visit ? channel.name : `# ${channel.name}` }} />
      <View style={{ flex: 1, width: '100%', maxWidth: 820, alignSelf: 'center' }}>
        <View style={{ padding: 12, borderBottomWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ flex: 1, color: colors.muted, fontSize: 14 }}>
            {[visit && channel.date && `Studio visit, ${niceDate(channel.date)}`, channel.about, channel.archived && 'Archived'].filter(Boolean).join('  ·  ')}
          </Text>
          {canArchive ? <Button title={channel.archived ? 'Reopen' : 'Archive'} kind="plain" onPress={() => actions.setArchived(channel.id, !channel.archived)} /> : null}
        </View>
        {note || hiddenHere ? (
          <View style={{ paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, backgroundColor: '#f4f1ea' }}>
            {note ? <Text accessibilityRole="alert" style={{ flex: 1, fontSize: 14, color: colors.ink }}>{note}</Text> : <Text style={{ flex: 1, fontSize: 14, color: colors.muted }}>Some messages here are hidden.</Text>}
            {hiddenHere ? <Button title="Show hidden" kind="plain" onPress={() => { all.forEach((m) => { if (m.channelId === id && m.authorId && hiddenPeople.has(m.authorId)) setHidden(m.authorId, false); }); setNote(''); }} /> : null}
          </View>
        ) : null}
        <FlatList ref={list} data={messages} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: 12, gap: 10 }}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
          ListEmptyComponent={<P muted>{visit ? 'No notes yet. Write what was seen and said, and what to follow up on.' : 'No messages yet. Say hello.'}</P>}
          renderItem={({ item: m }) => {
            const mine = m.mine ?? m.author === session.name;
            return (
              <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '85%' }}>
                <Text style={{ fontSize: 12, color: colors.muted, marginBottom: 2, textAlign: mine ? 'right' : 'left' }}>
                  {m.house ? `Ma’s House (${m.author.split(' ')[0]})` : m.author}{m.house ? '' : m.role === 'alumni' ? ' (alumni)' : m.role === 'admin' ? ' (artist)' : ''}  ·  {new Date(m.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                </Text>
                <View style={{ backgroundColor: mine ? colors.red : colors.card, borderRadius: 12, padding: 10, borderWidth: mine ? 0 : 1, borderColor: colors.line }}>
                  <Text selectable style={{ fontSize: 16, lineHeight: 22, color: mine ? '#fff' : colors.ink }}>{m.text}</Text>
                </View>
                {hosted && reported[m.id] ? <Text style={{ fontSize: 13, fontWeight: '700', color: colors.red, marginTop: 2 }}>Reported{reported[m.id] > 1 ? ' by ' + reported[m.id] + ' people' : ''}</Text> : null}
                {hosted && (!mine || isAdmin) && !m.id.startsWith('tmp-') ? (
                  open === m.id ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
                      {!mine ? <Button title="Report" kind="plain" onPress={() => reportMessage(m.id).then(() => { setNote('Reported to Ma’s House. Thank you.'); setOpen(''); }).catch((e) => setNote(e.message))} /> : null}
                      {!mine && m.authorId ? <Button title="Hide this person" kind="plain" onPress={() => { setHidden(m.authorId!, true); setNote('Their messages are hidden on this device.'); setOpen(''); }} /> : null}
                      {isAdmin ? <Button title="Remove" kind="danger" onPress={() => removeMessage(m.id).then(() => { setGone((g) => [...g, m.id]); setOpen(''); }).catch((e) => setNote(e.message))} /> : null}
                      <Button title="Cancel" kind="plain" onPress={() => setOpen('')} />
                    </View>
                  ) : (
                    <Pressable accessibilityRole="button" accessibilityLabel="Message options" onPress={() => setOpen(m.id)} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', minHeight: 32, justifyContent: 'center', paddingHorizontal: 4 }}>
                      <Text style={{ fontSize: 13, color: colors.muted, textDecorationLine: 'underline' }}>Options</Text>
                    </Pressable>
                  )
                ) : null}
              </View>
            );
          }} />
        {channel.archived ? <View style={{ padding: 14 }}><P muted>This studio visit is archived and read-only.</P></View> : (
          <View style={{ borderTopWidth: 1, borderColor: colors.line, backgroundColor: '#fff' }}>
          {session.role === 'admin' && session.artistSlug ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Posting as ${asHouse ? 'Ma’s House' : session.name}. Press to switch.`} onPress={() => actions.actAsArtist(asHouse)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, minHeight: 44 }}>
              <Text style={{ fontSize: 15, color: colors.muted }}>Posting as </Text>
              <Text style={{ fontSize: 15, fontWeight: '700', color: colors.ink }}>{asHouse ? 'Ma’s House' : session.name}</Text>
              <Text style={{ fontSize: 15, fontWeight: '700', color: colors.red, marginLeft: 'auto' }}>Switch</Text>
            </Pressable>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8, padding: 10, paddingTop: session.role === 'admin' && session.artistSlug ? 0 : 10 }}>
            <TextInput accessibilityLabel="Message" value={text} onChangeText={setText} placeholder={visit ? 'Add a note or message' : `Message #${channel.name}`}
              placeholderTextColor="#a39c90" multiline style={[s.input, { flex: 1, maxHeight: 120 }]}
              onKeyPress={(e: any) => { if (Platform.OS === 'web' && e.nativeEvent.key === 'Enter' && !e.nativeEvent.shiftKey) { e.preventDefault(); send(); } }} />
            <Button title="Send" onPress={send} disabled={!text.trim()} />
          </View>
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

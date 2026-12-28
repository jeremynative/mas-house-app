import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Chip, Field, H1, H2, Note, P, Page, Row } from '@/components/ui';
import { loadArtists, useFeed } from '@/lib/site';
import { station } from '@/lib/station';
import { actions, hosted, useStore } from '@/lib/store';
import { deleteMyAccount } from '@/lib/safety';
import { listTakes } from '@/lib/takes';
import { colors } from '@/lib/theme';
import type { Role } from '@/lib/types';

const ROLES: { role: Role; label: string; about: string }[] = [
  { role: 'visitor', label: 'Visitor or supporter', about: 'Browse and scan art, shop, join the public chat.' },
  { role: 'alumni', label: 'Alumni artist', about: 'Edit your artist page, share shows and news, alumni chat and studio visits.' },
  { role: 'admin', label: 'Ma’s House admin', about: 'Everything, plus add to Airtable, print labels and review submissions.' },
];

export default function Account() {
  const session = useStore((s) => s.session);
  const asArtist = useStore((s) => s.asArtist);
  const stationUrl = useStore((s) => s.stationUrl);
  const stationKey = useStore((s) => s.stationKey);
  const stationShared = useStore((s) => s.stationShared);
  const pending = useStore((s) => s.submissions.filter((x) => x.status === 'pending').length);
  const isAdmin = useStore((s) => s.session?.role === 'admin');
  const [takes, setTakes] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  useEffect(() => { if (hosted && isAdmin) listTakes().then((t) => setTakes(t.filter((x) => x.status === 'new').length)).catch(() => {}); }, [isAdmin]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('visitor');
  const [find, setFind] = useState('');
  const [slug, setSlug] = useState('');
  const [url, setUrl] = useState(stationUrl);
  const [key, setKey] = useState(stationKey);
  const [status, setStatus] = useState<{ tone: 'good' | 'warn'; text: string } | null>(null);
  const artists = useFeed(loadArtists);
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [withPassword, setWithPassword] = useState(false);
  const [password, setPassword] = useState('');
  const usePassword = async () => { setBusy(true); setProblem(''); const e = await actions.passwordSignIn(email, password); setBusy(false); if (e) setProblem(e); else setPassword(''); };
  const [problem, setProblem] = useState('');
  const ready = useStore((s) => s.ready);
  const people = useStore((s) => s.people);
  const sendCode = async () => { setBusy(true); setProblem(''); const e = await actions.requestCode(email, name); setBusy(false); if (e) setProblem(e); else setSentTo(email.trim()); };
  const useCode = async () => { setBusy(true); setProblem(''); const e = await actions.verifyCode(sentTo, code); setBusy(false); if (e) setProblem(e); else { setCode(''); setSentTo(''); } };
  useEffect(() => { setUrl(stationUrl || stationShared); setKey(stationKey); }, [stationUrl, stationShared, stationKey]);

  const matches = find.length >= 2 ? (artists.data || []).filter((a) => a.name.toLowerCase().includes(find.toLowerCase())).slice(0, 6) : [];
  const picked = (artists.data || []).find((a) => a.slug === slug);
  const emailOk = /^\S+@\S+\.\S+$/.test(email.trim());

  const check = async () => {
    const address = (/^https?:\/\//.test(url.trim()) || !url.trim() ? url : 'http://' + url.trim()).trim().replace(/\/+$/, '');
    actions.setStation(address, key);
    if (!url.trim()) { setStatus(null); return; }
    try {
      const h = await station.health();
      setStatus({ tone: 'good', text: `Connected. ${h.artworks} artworks ready to scan. Airtable ${h.airtable ? 'connected' : 'not connected yet'}.` +
        (key.trim() ? (h.admin ? ' Admin key accepted.' : ' Admin key not accepted.') : '') +
        (hosted && session?.role === 'admin' ? ((await actions.shareStation(address)) ? ' Could not share the address with everyone’s app.' : ' Everyone’s app now uses this address by itself.') : '') });
    } catch (e: any) { setStatus({ tone: 'warn', text: String(e?.message || e) }); }
  };

  return (
    <Page width={720}>
      {session ? (
        <>
          <H1>{session.name}</H1>
          <P muted>{session.email}  ·  {ROLES.find((r) => r.role === session.role)?.label}</P>
          <View style={{ marginTop: 16 }}>
            {session.role === 'admin' && session.artistSlug ? (
              <View style={{ marginBottom: 6 }}>
                <Text style={{ fontSize: 15, color: colors.muted, marginBottom: 6 }}>Use the app as</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <Chip label="Ma’s House admin" on={!asArtist} onPress={() => actions.actAsArtist(false)} />
                  <Chip label={`Artist: ${session.name}`} on={asArtist} onPress={() => actions.actAsArtist(true)} />
                </View>
                <P muted>{asArtist ? 'Your chat messages are posted under your own name. Admin tools stay available.' : 'Your chat messages are posted as Ma’s House.'}</P>
              </View>
            ) : null}
            {session.artistSlug && session.role !== 'visitor' ? <Row title="My artist page" sub="See and edit your page" onPress={() => router.push(`/artist/${session.artistSlug}` as any)} /> : null}
            {session.role !== 'visitor' ? <Row title="Share a show or news" sub="Send it to Ma’s House to repost" onPress={() => router.push('/submit' as any)} /> : null}
            {hosted && session.role === 'admin' ? <Row title="People and roles" sub={`${people.length} signed up. Choose who is alumni or admin.`} onPress={() => router.push('/admin/people' as any)} /> : null}
            {hosted && session.role === 'admin' ? <Row title="Artist recordings" sub={takes ? takes + ' waiting to be edited' : 'Nothing waiting'} onPress={() => router.push('/admin/recordings' as any)} /> : null}
            {session.role === 'admin' ? <Row title="Alumni submissions" sub={pending ? `${pending} waiting for review` : 'Nothing waiting'} onPress={() => router.push('/admin/review' as any)} /> : null}
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
            <Button title="Go to the app" onPress={() => router.replace('/' as any)} />
            <Button title="Sign out" kind="plain" onPress={() => actions.signOut()} />
          </View>
          {hosted ? (
            <View style={{ marginTop: 28, paddingTop: 16, borderTopWidth: 1, borderColor: colors.line }}>
              {confirmDelete ? (
                <>
                  <P>Delete your account? Your sign-in, chat messages, submissions and recordings list are removed for good. This cannot be undone.</P>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 }}>
                    <Button title={deleting ? 'Deleting…' : 'Yes, delete my account'} kind="danger" onPress={() => { if (deleting) return; setDeleting(true); deleteMyAccount().then(() => { setConfirmDelete(false); setDeleting(false); }).catch((e) => { setDeleting(false); setStatus({ tone: 'warn', text: e.message }); }); }} />
                    <Button title="Keep my account" kind="plain" onPress={() => setConfirmDelete(false)} />
                  </View>
                </>
              ) : <Button title="Delete my account" kind="plain" onPress={() => setConfirmDelete(true)} />}
            </View>
          ) : null}
        </>
      ) : hosted ? (
        <>
          <H1>Sign in</H1>
          {!ready ? <P muted>Checking your sign-in…</P> : sentTo ? (
            <>
              <P>We emailed a sign-in link to {sentTo}. Open that email on this device and press the link. If the email shows a 6-digit code, you can type it here instead.</P>
              <View style={{ marginTop: 12 }}>
                <Field label="Code from the email" value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" autoCapitalize="none" />
              </View>
              {problem ? <Note tone="warn">{problem}</Note> : null}
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button title="Sign in" busy={busy} disabled={code.trim().length < 6} onPress={useCode} />
                <Button title="Use a different email" kind="plain" onPress={() => { setSentTo(''); setCode(''); setProblem(''); }} />
              </View>
            </>
          ) : withPassword ? (
            <>
              <P muted>For accounts Ma’s House has given a password.</P>
              <View style={{ marginTop: 12 }}>
                <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
                <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="current-password" />
              </View>
              {problem ? <Note tone="warn">{problem}</Note> : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                <Button title="Sign in" busy={busy} disabled={!emailOk || !password} onPress={usePassword} />
                <Button title="Email me a link instead" kind="plain" onPress={() => { setWithPassword(false); setPassword(''); setProblem(''); }} />
              </View>
            </>
          ) : (
            <>
              <P muted>No password. We email you a sign-in link each time you sign in on a new device. Alumni and admin access is switched on by Ma’s House after your first sign-in.</P>
              <View style={{ marginTop: 12 }}>
                <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
                <Field label="Your name" value={name} onChangeText={setName} autoCapitalize="words" autoComplete="name" hint="Shown next to your chat messages. Only needed the first time." />
              </View>
              {problem ? <Note tone="warn">{problem}</Note> : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                <Button title="Email me a sign-in link" busy={busy} disabled={!emailOk} onPress={sendCode} />
                <Button title="I have a password" kind="plain" onPress={() => { setWithPassword(true); setProblem(''); }} />
              </View>
            </>
          )}
        </>
      ) : (
        <>
          <H1>Sign in</H1>
          <Note>Preview sign-in: it is kept on this device only and has no password. Real accounts, with a sign-in link sent by email and alumni and admin roles approved by Ma’s House, switch on with the hosted backend.</Note>
          <Field label="Your name" value={name} onChangeText={setName} autoCapitalize="words" autoComplete="name" />
          <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
          <Text style={{ fontSize: 14, fontWeight: '700', color: colors.ink, marginBottom: 6 }}>I am a</Text>
          {ROLES.map((r) => (
            <Row key={r.role} title={r.label} sub={r.about} onPress={() => setRole(r.role)}
              right={<Text style={{ fontSize: 20, color: colors.red }}>{role === r.role ? '●' : '○'}</Text>} />
          ))}
          {role === 'alumni' ? (
            <View style={{ marginTop: 8 }}>
              <Field label="Find your artist page" value={picked ? picked.name : find} onChangeText={(t) => { setSlug(''); setFind(t); }}
                hint={picked ? 'Linked to your page.' : 'Type your name as it appears on mashouse.studio.'} />
              {!picked ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: -6, marginBottom: 12 }}>
                {matches.map((a) => <Chip key={a.slug} label={a.label ? `${a.name} (${a.label})` : a.name} onPress={() => setSlug(a.slug)} />)}</View> : null}
            </View>
          ) : null}
          <View style={{ alignItems: 'flex-start', marginTop: 8 }}>
            <Button title="Sign in" disabled={!name.trim() || !emailOk}
              onPress={() => actions.signIn({ name: name.trim(), email: email.trim(), role, artistSlug: role === 'alumni' ? slug || undefined : undefined })} />
          </View>
        </>
      )}

      {(!hosted || session?.role === 'admin') ? (<>
      <H2>Ma’s House station</H2>
      <P muted>The station is the service on the house PC that recognises artworks, adds them to Airtable and prints labels. Its address is shown when it starts.</P>
      <View style={{ marginTop: 10 }}>
        <Field label="Station address" value={url} onChangeText={setUrl} placeholder="http://192.168.1.20:8790" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        {session?.role === 'admin' ? <Field label="Admin station key" value={key} onChangeText={setKey} autoCapitalize="characters" autoCorrect={false} secureTextEntry
          hint="Shown in the station window. Needed to add artworks and print." /> : null}
      </View>
      {status ? <Note tone={status.tone}>{status.text}</Note> : null}
      <View style={{ alignItems: 'flex-start' }}><Button title="Save and test" kind="plain" onPress={check} /></View>
      </>) : null}
    </Page>
  );
}

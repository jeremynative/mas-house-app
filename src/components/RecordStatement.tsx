import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button, P } from '@/components/ui';
import { sendTake } from '@/lib/takes';
import { colors } from '@/lib/theme';

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

// Shown to an artist on their own artwork: record a rough statement and send it privately to Ma's House.
export function RecordStatement({ artworkId, title, artistSlug, by }: { artworkId: string; title: string; artistSlug: string; by: string }) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const rec = useAudioRecorderState(recorder, 500);
  const [uri, setUri] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  const player = useAudioPlayer(uri || null);
  const sound = useAudioPlayerStatus(player);

  const start = async () => {
    setError('');
    try {
      const ok = await requestRecordingPermissionsAsync();
      if (!ok.granted) { setError('Allow the microphone for Ma’s House in your device settings, then try again.'); return; }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setUri(''); setState('idle');
    } catch (e: any) { setError(e?.message || 'Recording could not start.'); }
  };
  const stop = async () => {
    try {
      const len = rec.durationMillis / 1000;
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      setSeconds(len); setUri(recorder.uri || '');
    } catch (e: any) { setError(e?.message || 'Recording could not be saved.'); }
  };
  const send = async () => {
    setState('sending'); setError('');
    try { await sendTake({ uri, artworkId, title, artistSlug, by, seconds }); setState('sent'); setUri(''); }
    catch (e: any) { setState('idle'); setError(e?.message || 'The recording could not be sent.'); }
  };
  const play = () => { if (sound.playing) player.pause(); else { if (sound.duration && sound.currentTime >= sound.duration - 0.2) player.seekTo(0); player.play(); } };

  return (
    <View style={{ marginTop: 18, padding: 14, borderWidth: 1, borderColor: colors.line, borderRadius: 10, backgroundColor: colors.card }}>
      <Text style={{ fontSize: 17, fontWeight: '700', color: colors.ink, marginBottom: 4 }}>Record your statement</Text>
      <P muted>This is your artwork. Record yourself talking about it; a rough take is fine. Only Ma’s House staff can hear it. They will edit it and publish a finished version.</P>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 10 }}>
        {rec.isRecording ? (
          <>
            <Button title="Stop" kind="danger" onPress={stop} />
            <Text style={{ fontSize: 17, fontWeight: '700', color: colors.red }}>Recording  {clock(rec.durationMillis / 1000)}</Text>
          </>
        ) : uri ? (
          <>
            <Button title={sound.playing ? 'Pause' : `Play back  ${clock(seconds)}`} kind="plain" onPress={play} />
            <Button title={state === 'sending' ? 'Sending…' : 'Send to Ma’s House'} onPress={state === 'sending' ? () => {} : send} />
            <Button title="Record again" kind="plain" onPress={start} />
          </>
        ) : (
          <Button title={state === 'sent' ? 'Record another' : 'Record'} onPress={start} />
        )}
      </View>
      {state === 'sent' ? <View style={{ marginTop: 8 }}><P>Sent. Ma’s House has been told there is a new recording to edit.</P></View> : null}
      {error ? <Text accessibilityRole="alert" style={{ color: colors.red, fontSize: 15, marginTop: 8 }}>{error}</Text> : null}
    </View>
  );
}

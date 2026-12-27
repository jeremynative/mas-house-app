import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import * as Print from 'expo-print';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Button, Chip, Field, H2, Note, P, Page } from '@/components/ui';
import { findArtwork, forSale, labelLines, useCatalog } from '@/lib/catalog';
import { station } from '@/lib/station';
import { useStore } from '@/lib/store';

const SIZES = [
  { name: '2 × 1 in label', w: 2, h: 1 },
  { name: '3 × 2 in label', w: 3, h: 2 },
  { name: '4 × 6 in label', w: 4, h: 6 },
  { name: '5 × 3.5 in wall card', w: 5, h: 3.5 },
  { name: 'Letter sheet', w: 8.5, h: 11 },
];
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export default function PrintLabel() {
  const params = useLocalSearchParams<{ id?: string; lines?: string }>();
  const admin = useStore((s) => s.session?.role === 'admin');
  const artwork = findArtwork(useCatalog(), params.id || '');
  const [withPrice, setWithPrice] = useState(false);
  const [size, setSize] = useState(SIZES[0]);
  const [custom, setCustom] = useState({ w: '', h: '' });
  const [printers, setPrinters] = useState<string[]>([]);
  const [printer, setPrinter] = useState('');
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ tone: 'good' | 'warn'; text: string } | null>(null);

  const lines = useMemo<string[]>(() => {
    if (artwork) return labelLines(artwork, withPrice);
    try { return JSON.parse(params.lines || '[]'); } catch { return []; }
  }, [artwork, withPrice, params.lines]);
  const w = Number(custom.w) > 0 ? Number(custom.w) : size.w;
  const h = Number(custom.h) > 0 ? Number(custom.h) : size.h;

  useEffect(() => {
    if (!admin) return;
    station.printers().then((r) => { setPrinters(r.printers); setPrinter((p) => p || r.printers.find((n) => /JD-268/i.test(n)) || r.printers[0] || ''); })
      .catch((e) => setMsg({ tone: 'warn', text: String(e.message || e) }));
  }, [admin]);
  useEffect(() => {
    if (!admin || !lines.length) return;
    let live = true;
    station.label({ lines, widthIn: w, heightIn: h }).then((r) => live && setPreview(r.preview)).catch(() => live && setPreview(''));
    return () => { live = false; };
  }, [admin, lines, w, h]);

  if (!admin) return <Page><P>Only Ma’s House admins can print labels.</P></Page>;
  if (!lines.length) return <Page><P>Nothing to print.</P></Page>;

  const printAtStation = async () => {
    setBusy('station'); setMsg(null);
    try {
      await station.label({ lines, widthIn: w, heightIn: h, printer, print: true });
      setMsg({ tone: 'good', text: `Sent to ${printer}.` });
    } catch (e: any) { setMsg({ tone: 'warn', text: String(e?.message || e) }); } finally { setBusy(''); }
  };
  const printFromDevice = async () => {
    setBusy('device'); setMsg(null);
    const pt = Math.max(7, Math.min(28, (Math.min(w, h * 1.6) * 72) / 11));
    const html = `<html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>
      @page { size: ${w}in ${h}in; margin: 0 } html,body { margin:0; height:100% }
      body { display:flex; flex-direction:column; justify-content:center; padding:${Math.min(w, h) * 0.08}in; box-sizing:border-box;
        font-family: Arial, Helvetica, sans-serif; font-size:${pt}pt; line-height:1.25 } b { display:block }
      </style></head><body>${lines.map((l, i) => (i === 0 ? `<b>${esc(l)}</b>` : `<div>${esc(l)}</div>`)).join('')}</body></html>`;
    try { await Print.printAsync({ html, width: Math.round(w * 72), height: Math.round(h * 72) }); }
    catch (e: any) { if (!/cancel|did not complete/i.test(String(e?.message))) setMsg({ tone: 'warn', text: String(e?.message || e) }); }
    finally { setBusy(''); }
  };

  return (
    <Page width={720}>
      {preview ? <Image source={{ uri: `data:image/png;base64,${preview}` }} accessibilityLabel={`Label preview: ${lines.join(', ')}`}
        style={{ width: '100%', maxWidth: 420, aspectRatio: w / h, maxHeight: 420, alignSelf: 'center', borderWidth: 1, borderColor: '#cfc7b8', backgroundColor: '#fff' }} contentFit="contain" />
        : <P muted>{lines.join('\n')}</P>}
      {artwork && forSale(artwork) ? <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
        <Chip label="Without price" on={!withPrice} onPress={() => setWithPrice(false)} />
        <Chip label="With price" on={withPrice} onPress={() => setWithPrice(true)} /></View> : null}

      <H2>Label size</H2>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {SIZES.map((sz) => <Chip key={sz.name} label={sz.name} on={!custom.w && !custom.h && size === sz} onPress={() => { setSize(sz); setCustom({ w: '', h: '' }); }} />)}
      </View>
      <View style={{ flexDirection: 'row', gap: 12, marginTop: 12 }}>
        <View style={{ flex: 1 }}><Field label="Other width (inches)" value={custom.w} onChangeText={(t) => setCustom((c) => ({ ...c, w: t }))} keyboardType="decimal-pad" /></View>
        <View style={{ flex: 1 }}><Field label="Other height (inches)" value={custom.h} onChangeText={(t) => setCustom((c) => ({ ...c, h: t }))} keyboardType="decimal-pad" /></View>
      </View>

      <H2>Printer</H2>
      {printers.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {printers.map((p) => <Chip key={p} label={p} on={printer === p} onPress={() => setPrinter(p)} />)}</View>
        : <P muted>No station printers found yet.</P>}
      {msg ? <Note tone={msg.tone}>{msg.text}</Note> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
        <Button title={`Print ${w} × ${h} in`} onPress={printAtStation} busy={busy === 'station'} disabled={!printer} />
        <Button title="Print from this device instead" kind="plain" onPress={printFromDevice} busy={busy === 'device'} />
      </View>
      <P muted>The station prints on any printer installed on the house PC. “This device” opens your phone or computer’s own print dialog (AirPrint and Wi-Fi printers).</P>
    </Page>
  );
}

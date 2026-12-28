// An artwork picture people can look at closely: pinch it in place, or tap it to open it full screen,
// where it can be pinched, dragged and double-tapped.
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, Pressable, type StyleProp, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

export function ZoomImage({ source, label, style }: { source: string; label: string; style?: StyleProp<ViewStyle> }) {
  const [open, setOpen] = useState(false);
  const scale = useSharedValue(1);
  const pinch = Gesture.Pinch()
    .onUpdate((e) => { scale.value = Math.min(4, Math.max(1, e.scale)); })
    .onFinalize(() => { scale.value = withTiming(1); });
  const tap = Gesture.Tap().maxDuration(300).runOnJS(true).onEnd((_e, ok) => { if (ok) setOpen(true); });
  const zoomed = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }], zIndex: scale.value > 1 ? 10 : 0 }));
  return (
    <>
      <GestureDetector gesture={Gesture.Simultaneous(pinch, tap)}>
        <Animated.View style={[style, zoomed]} accessible accessibilityRole="imagebutton" accessibilityLabel={`${label}. Opens full screen.`}>
          <Image source={source} style={{ width: '100%', height: '100%', borderRadius: 10 }} contentFit="contain" />
        </Animated.View>
      </GestureDetector>
      <Modal visible={open} animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent>
        {open ? <Lightbox source={source} label={label} close={() => setOpen(false)} /> : null}
      </Modal>
    </>
  );
}

function Lightbox({ source, label, close }: { source: string; label: string; close: () => void }) {
  const { width, height } = useWindowDimensions();
  const scale = useSharedValue(1), start = useSharedValue(1);
  const x = useSharedValue(0), y = useSharedValue(0), x0 = useSharedValue(0), y0 = useSharedValue(0);
  const pinch = Gesture.Pinch()
    .onStart(() => { start.value = scale.value; })
    .onUpdate((e) => { scale.value = Math.min(6, Math.max(1, start.value * e.scale)); })
    .onEnd(() => { if (scale.value < 1.05) { scale.value = withTiming(1); x.value = withTiming(0); y.value = withTiming(0); } });
  const pan = Gesture.Pan()
    .onStart(() => { x0.value = x.value; y0.value = y.value; })
    .onUpdate((e) => {
      const mx = ((scale.value - 1) * width) / 2, my = ((scale.value - 1) * height) / 2;
      x.value = Math.min(mx, Math.max(-mx, x0.value + e.translationX));
      y.value = Math.min(my, Math.max(-my, y0.value + e.translationY));
    });
  const twice = Gesture.Tap().numberOfTaps(2).onEnd(() => {
    const next = scale.value > 1 ? 1 : 2.5;
    scale.value = withTiming(next); x.value = withTiming(0); y.value = withTiming(0);
  });
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }] }));
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#000' }}>
      <GestureDetector gesture={Gesture.Simultaneous(pinch, pan, twice)}>
        <Animated.View style={[{ flex: 1 }, moved]}>
          <Image source={source} style={{ flex: 1 }} contentFit="contain" accessibilityLabel={label} />
        </Animated.View>
      </GestureDetector>
      <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Close" hitSlop={12}
        style={{ position: 'absolute', top: 44, right: 16, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="close" size={28} color="#fff" />
      </Pressable>
    </GestureHandlerRootView>
  );
}

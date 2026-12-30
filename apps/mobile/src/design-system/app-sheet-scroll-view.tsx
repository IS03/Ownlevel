import { useMemo } from 'react';
import type { ScrollViewProps } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { scrollTo, useAnimatedRef, useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';

import { useAppSheetDrag } from './app-sheet';
import { layout } from './brand';

/**
 * The scroll of an AppSheet that also closes it (#1014): a downward drag that starts with the content at its top, header included,
 * moves the sheet; any other one only scrolls. The two gestures run together, so the scroll keeps its own physics and rows their press.
 * A quick flick needs some distance too: a brush over the content never closes the sheet.
 */
export function AppSheetScrollView({ children, testID, ...props }: Omit<ScrollViewProps, 'onScroll' | 'ref'>) {
  const drag = useAppSheetDrag();
  const list = useAnimatedRef<Animated.ScrollView>();
  const y = useSharedValue(0), armed = useSharedValue(false), pulling = useSharedValue(false);
  const onScroll = useAnimatedScrollHandler(event => { y.set(event.contentOffset.y); });
  const gesture = useMemo(() => {
    const pan = Gesture.Pan().withTestId(`${testID ?? 'app-sheet-scroll'}-pan`).enabled(!drag.locked).activeOffsetY(8).failOffsetX([-24, 24])
      .onBegin(() => { armed.set(y.get() <= 0.5); pulling.set(false); })
      // eslint-disable-next-line react-hooks/refs -- a worklet: it reads the scroll's ref only while a drag runs, never during render
      .onUpdate(event => {
        if (!armed.get()) return;
        if (event.translationY > 0) pulling.set(true);
        if (!pulling.get()) return;
        // While the sheet follows the finger, the content stays at its top, also on the way back up.
        if (y.get() > 0) scrollTo(list, 0, 0, false);
        drag.follow(event.translationY);
      })
      .onEnd((event, success) => { if (pulling.get()) drag.release(event.translationY, event.velocityY, success, layout.minTouch); })
      .onFinalize(() => { armed.set(false); pulling.set(false); });
    return Gesture.Simultaneous(pan, Gesture.Native());
  }, [armed, drag, list, pulling, testID, y]);
  // No bounce: at the top it would move the content on top of the sheet's own movement.
  return <GestureDetector gesture={gesture}>
    <Animated.ScrollView {...props} bounces={false} overScrollMode="never" onScroll={onScroll} ref={list} scrollEventThrottle={16} testID={testID}>{children}</Animated.ScrollView>
  </GestureDetector>;
}

import { Children, createContext, isValidElement, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions, type NativeScrollEvent, type ScrollViewProps, type ViewProps } from 'react-native';
import { Gesture, GestureDetector, type NativeGesture } from 'react-native-gesture-handler';
import Animated, { ReduceMotion, interpolate, makeMutable, measure, runOnJS, scrollTo, useAnimatedProps, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useFrameCallback,
  useSharedValue, withSpring, withTiming, type AnimatedRef, type SharedValue } from 'react-native-reanimated';
import { AppIcon, AppText, PressFeedback, brandTokens, radius, sizes, spacing, useOwnlevelTheme, useReduceMotion } from '@/design-system';
import { useReduceTransparency } from '@/design-system/glass';
import { haptics } from '@/platform/haptics';

export const DRAG_DELAY = 400;
export const PRESS_SCALE = 0.985;
export const LIFT_SCALE = 1.018;
const spring = { damping: 24, stiffness: 300, mass: 0.7 };
type DragScroll = { ref: AnimatedRef<Animated.ScrollView>; y: SharedValue<number>; contentHeight: SharedValue<number>;
  gesture: NativeGesture; owner: SharedValue<string | null> };
type DragScrollState = Omit<DragScroll, 'gesture'>;
export const SessionDragScrollContext = createContext<DragScroll | null>(null);

export function itemTop(ids: readonly string[], heights: Record<string, number>, id: string): number {
  'worklet';
  let top = 0;
  for (const key of ids) { if (key === id) break; top += heights[key] ?? 0; }
  return top;
}
/** iOS can also activate the long-press pan from fast movement before the hold
 * elapses. That touch is a scroll: only a real hold may lift and claim it. */
export function isHoldActivation(pressedAt: number, now: number, delay = DRAG_DELAY): boolean {
  'worklet';
  return now - pressedAt >= delay - 40;
}
/** Gesture-callback clock (UI thread), never read during render. */
function gestureClock(): number {
  'worklet';
  return Date.now();
}
/** Read-modify-write on the UI runtime. A JS-thread `.value` read is
 * synchronous but `.set()` is only scheduled, so a batch of onLayout events
 * (mount, expand/collapse) would overwrite each other and leave items unmeasured. */
export function recordItemHeight(heights: SharedValue<Record<string, number>>, id: string, height: number) {
  heights.modify(current => { 'worklet'; return { ...current, [id]: height }; });
}
export type SlotState = { lifted: boolean; translation: number; slots: string };
/** How an item reaches its translation. After a confirmed reorder the native
 * flow order stays the mount order, so a card's height change (expand/collapse)
 * also changes the compensating translation. Yoga has already moved the views:
 * springing that change would slide the card through its old slot. Only a
 * change of slots (drag, drop, revert, external order) animates. */
export function slotMotion(previous: SlotState | null, next: SlotState): 'follow' | 'spring' | 'snap' {
  'worklet';
  if (next.lifted) return 'follow';
  if (previous && (previous.lifted || previous.slots !== next.slots)) return 'spring';
  return 'snap';
}
export function dragOrder(ids: readonly string[], heights: Record<string, number>, id: string, top: number): string[] {
  'worklet';
  const index = ids.indexOf(id);
  if (index < 0) return [...ids];
  // Insert the dragged HEADER/row top among the remaining slots. Using the
  // expanded card's center would require dragging it far offscreen to move up.
  const remaining = ids.filter(key => key !== id);
  let target = 0, offset = 0;
  for (const key of remaining) {
    const height = heights[key] ?? 0;
    if (top > offset + height / 2) target++;
    offset += height;
  }
  if (target === index) return [...ids];
  const next = [...ids]; next.splice(index, 1); next.splice(target, 0, id); return next;
}
type DragList = {
  order: SharedValue<string[]>; base: SharedValue<string[]>; heights: SharedValue<Record<string, number>>;
  active: SharedValue<string | null>; top: SharedValue<number>; pointer: SharedValue<number>;
  delta: SharedValue<number>; origin: SharedValue<number>; scrollStart: SharedValue<number>; settling: SharedValue<boolean>;
  scroll: DragScrollState | null; lift: (id: string) => void; finish: (ids: string[], success: boolean) => void;
};
const ListContext = createContext<DragList | null>(null);
type DragItem = { list: DragList; id: string; scale: SharedValue<number> };
const ItemContext = createContext<DragItem | null>(null);

/** Layout stays in React; only transforms, slot order and edge scrolling run per frame. */
export function NativeReorderList({ ids, children, onLift, onDrop, onCancel }: {
  ids: string[]; children: ReactNode; onLift: (id: string) => boolean;
  onDrop: (ids: string[]) => Promise<boolean>; onCancel: () => void;
}) {
  const scrollContext = useContext(SessionDragScrollContext);
  // Worklets only capture refs/shared values, never a JS Gesture instance.
  const scroll = useMemo(() => scrollContext ? { ref: scrollContext.ref, y: scrollContext.y,
    contentHeight: scrollContext.contentHeight, owner: scrollContext.owner } : null, [scrollContext]);
  const [mountOrder, setMountOrder] = useState(ids);
  // Keep native flow order stable across a confirmed reorder: the UI-thread
  // spring changes visual slots, not Yoga origin + transform at the same time.
  // Only membership changes replace/append native children.
  const layoutIds = [...mountOrder.filter(id => ids.includes(id)), ...ids.filter(id => !mountOrder.includes(id))];
  if (layoutIds.join('|') !== mountOrder.join('|')) setMountOrder(layoutIds);
  const order = useSharedValue(ids), base = useSharedValue(ids), heights = useSharedValue<Record<string, number>>({});
  const active = useSharedValue<string | null>(null), top = useSharedValue(0), pointer = useSharedValue(0);
  const delta = useSharedValue(0), origin = useSharedValue(0), scrollStart = useSharedValue(0), settling = useSharedValue(false);
  const current = useRef({ ids, layoutIds, onLift, onDrop, onCancel });
  useLayoutEffect(() => { current.current = { ids, layoutIds, onLift, onDrop, onCancel }; });
  const accepted = useRef(false);
  const signature = ids.join('|');
  const layoutSignature = layoutIds.join('|');
  useLayoutEffect(() => {
    base.set(current.current.layoutIds); order.set(current.current.ids);
  }, [signature, layoutSignature, base, order]);
  useEffect(() => () => {
    if (active.value && scroll?.owner.value === active.value) scroll.owner.set(null);
    if (accepted.current) current.current.onCancel();
  }, [active, scroll]);
  const lift = useCallback((id: string) => {
    accepted.current = current.current.onLift(id);
    if (accepted.current) haptics.selection();
    else { if (scroll?.owner.value === id) scroll.owner.set(null); active.set(null); order.set(current.current.ids); }
  }, [active, order, scroll]);
  const finish = useCallback(async (next: string[], success: boolean) => {
    if (!accepted.current || !success) {
      current.current.onCancel(); order.set(current.current.ids);
    } else {
      try {
        const confirmed = await current.current.onDrop(next);
        if (confirmed) haptics.selection();
        else order.set(current.current.ids);
      } catch { current.current.onCancel(); order.set(current.current.ids); }
    }
    accepted.current = false; settling.set(false);
  }, [order, settling]);
  useFrameCallback(frame => {
    if (!scroll || !active.value) return;
    const bounds = measure(scroll.ref); if (!bounds) return;
    const edge = 60, localY = pointer.value - bounds.pageY;
    const speed = localY < edge ? -240 * Math.min(1, (edge - localY) / edge)
      : localY > bounds.height - edge ? 240 * Math.min(1, (localY - bounds.height + edge) / edge) : 0;
    if (speed) {
      // A large-title screen rests at a negative offset: never snap it to 0 mid-drag.
      const next = Math.max(Math.min(0, scroll.y.value), Math.min(Math.max(0, scroll.contentHeight.value - bounds.height),
        scroll.y.value + speed * Math.min(frame.timeSincePreviousFrame ?? 16, 32) / 1000));
      scroll.y.set(next); scrollTo(scroll.ref, 0, next, false);
    }
    top.set(origin.value + delta.value + scroll.y.value - scrollStart.value);
    order.set(dragOrder(order.value, heights.value, active.value, top.value));
  });
  const value = useMemo(() => ({ order, base, heights, active, top, pointer, delta, origin, scrollStart, settling, scroll, lift, finish }),
    [order, base, heights, active, top, pointer, delta, origin, scrollStart, settling, scroll, lift, finish]);
  const byId = new Map(Children.toArray(children).flatMap(child => isValidElement<{ id: string }>(child) ? [[child.props.id, child] as const] : []));
  // Visibility and content height must NEVER depend on asynchronous onLayout
  // coverage. Yoga lays out visible rows even before any drag measurements.
  return <ListContext.Provider value={value}><View>{layoutIds.map(id => byId.get(id))}</View></ListContext.Provider>;
}
/**
 * `floating`: held, the row rises on its own surface, wider than the row so its text keeps an inner margin. For rows without a fill
 * of their own; the others keep the one they paint. `separator`: the hairline under the row, which fades while it is held.
 */
export function NativeReorderItem({ id, children, gap = spacing.sm, floating = false, separator = false }: { id: string; children: ReactNode; gap?: number; floating?: boolean; separator?: boolean }) {
  const list = useContext(ListContext);
  if (!list) throw new Error('NativeReorderItem requires a list');
  return <ReorderItem list={list} id={id} gap={gap} floating={floating} separator={separator}>{children}</ReorderItem>;
}
function ReorderItem({ list, id, gap, floating, separator, children }: { list: DragList; id: string; gap: number; floating: boolean; separator: boolean; children: ReactNode }) {
  const reduceMotion = useReduceMotion();
  const scale = useSharedValue(1), offset = useSharedValue(0), raised = useSharedValue(0);
  // A fade, so it stays with Reduce Motion; the scale does not.
  useAnimatedReaction(() => list.active.value === id, (held, before) => {
    if (held !== (before ?? false)) raised.set(withTiming(held ? 1 : 0, { duration: brandTokens.motion.duration.fast, reduceMotion: ReduceMotion.Never }));
  });

  useAnimatedReaction(() => {
    const lifted = list.active.value === id;
    const translation = (lifted ? list.top.value : itemTop(list.order.value, list.heights.value, id)) - itemTop(list.base.value, list.heights.value, id);
    return { lifted, translation, slots: `${list.order.value.join('|')}/${list.base.value.join('|')}` };
  }, (next, previous) => {
    const motion = slotMotion(previous, next);
    offset.set(motion === 'spring' ? withSpring(next.translation, spring) : next.translation);
  });
  const style = useAnimatedStyle(() => {
    const lifted = list.active.value === id;
    // The held card follows the finger directly; the reaction moves the rest.
    const translateY = lifted ? list.top.value - itemTop(list.base.value, list.heights.value, id) : offset.value;
    return { transform: [{ translateY }, { scale: reduceMotion ? 1 : scale.value }],
      // Still above its neighbours while it settles into its place.
      zIndex: lifted ? 20 : raised.value > 0 ? 10 : 0, elevation: lifted && !floating ? 8 : 0, shadowOpacity: lifted && !floating ? 0.16 : 0,
      opacity: scale.value < 1 ? 0.94 : 1 };
  });
  const value = useMemo(() => ({ list, id, scale }), [list, id, scale]);
  return <ItemContext.Provider value={value}><Animated.View testID={`drag-item-${id}`} style={[styles.item, { paddingBottom: gap }, style]}
    onLayout={event => recordItemHeight(list.heights, id, event.nativeEvent.layout.height)}>
    {floating ? <FloatingSurface id={id} gap={gap} raised={raised} /> : null}
    {children}
    {separator ? <RowSeparator raised={raised} /> : null}
  </Animated.View></ItemContext.Provider>;
}
/** What holds the lifted row: rounded, nearly opaque (opaque with Reduce Transparency) and with one light shadow. Not glass: it is a row. */
function FloatingSurface({ id, gap, raised }: { id: string; gap: number; raised: SharedValue<number> }) {
  const { colors } = useOwnlevelTheme(), reduceTransparency = useReduceTransparency();
  const shown = useAnimatedStyle(() => ({ opacity: raised.value }));
  return <Animated.View pointerEvents="none" testID={`drag-surface-${id}`} style={[styles.floating, { bottom: gap, borderColor: colors.border }, shown]}>
    <View style={[StyleSheet.absoluteFill, styles.floatingFill, { backgroundColor: colors.surface, opacity: reduceTransparency ? 1 : 0.94 }]} />
  </Animated.View>;
}
function RowSeparator({ raised }: { raised: SharedValue<number> }) {
  const { colors } = useOwnlevelTheme();
  const shown = useAnimatedStyle(() => ({ opacity: 1 - raised.value }));
  return <Animated.View pointerEvents="none" style={[styles.separator, { backgroundColor: colors.border }, shown]} />;
}
type Swipe = { x: SharedValue<number>; width: SharedValue<number>; disabled: boolean; settled: (open: boolean) => void };
const SwipeContext = createContext<Swipe | null>(null);
export type SwipeAction = { label: string; onPress: () => void; destructive?: boolean; disabled?: boolean };
/**
 * The destructive action is only the bin; the others need their words. Every one keeps a gap before it, so none touches the row.
 * `strip`: what stays of the open row, which with the screen margin leaves a full touch target to close it.
 */
const ACTION_WIDTH = { destructive: 52, plain: 84, letter: 7, strip: sizes.touchTarget - spacing.lg } as const, ACTION_GAP = spacing.sm;
/** Letters of the longer line once a label is split in at most two, always between words. */
const lineLetters = (label: string) => {
  const words = label.split(' ');
  return Math.min(...words.map((_, cut) => Math.max(words.slice(0, cut + 1).join(' ').length, words.slice(cut + 1).join(' ').length)));
};
/**
 * How the actions share the row. Their text follows Dynamic Type as far as they all fit: every button holds its words whole and
 * none leaves the row. `textScale` is the size they can reach. The narrowest iPhone (320 pt, a 288 pt row) fits three at the base size.
 */
export function swipeActionLayout(actions: readonly SwipeAction[], rowWidth: number, fontScale: number): { textScale: number; widths: number[]; total: number } {
  const layout = (textScale: number) => {
    const widths = actions.map(action => action.destructive ? ACTION_WIDTH.destructive
      : Math.max(ACTION_WIDTH.plain, Math.ceil(2 * spacing.xs + ACTION_WIDTH.letter * textScale * lineLetters(action.label))));
    return { textScale, widths, total: widths.reduce((sum, item) => sum + item + ACTION_GAP, 0) };
  };
  let result = layout(Math.max(1, fontScale));
  while (result.textScale > 1 && result.total > rowWidth - ACTION_WIDTH.strip) result = layout(Math.max(1, result.textScale - 0.05));
  return result;
}
// One open row at a time across the app: opening another closes the previous one,
// and scrolling past a small threshold closes it (see `closeSwipeOnScroll`).
let openSwipeClose: (() => void) | null = null;
const swipeScrollAnchor = makeMutable<number | null>(null);
export function closeOpenSwipeActions() { const close = openSwipeClose; openSwipeClose = null; swipeScrollAnchor.set(null); close?.(); }
/** Call from a scroll worklet with the content offset. */
export function closeSwipeOnScroll(y: number) {
  'worklet';
  const anchor = swipeScrollAnchor.value;
  if (anchor === null) return;
  if (anchor < 0) { swipeScrollAnchor.set(y); return; }
  if (Math.abs(y - anchor) > 12) { swipeScrollAnchor.set(null); runOnJS(closeOpenSwipeActions)(); }
}
/** Swipe gestures attach to the non-editable handles/header, never to numeric inputs. */
/**
 * Where a swipe rests when the finger lifts. It follows the direction of the gesture, not only where the row ended up:
 * an open row closes after a short move or flick to the right, and a closed one opens after 42 pt or a firm flick left.
 */
export function swipeSettlesOpen(start: number, x: number, velocityX: number): boolean {
  'worklet';
  if (start < 0) return !(x > start + 24 || velocityX > 250);
  return x < -42 || (velocityX < -500 && x < -8);
}
export function NativeSwipeActions({ actions, disabled, children, label }: { actions: SwipeAction[]; disabled: boolean; children: ReactNode; label: string }) {
  const screen = useWindowDimensions(), [rowWidth, setRowWidth] = useState<number | null>(null);
  const x = useSharedValue(0), { textScale, widths, total: width } = swipeActionLayout(actions, rowWidth ?? screen.width - 2 * spacing.lg, screen.fontScale);
  const actionWidth = useSharedValue(width);
  const [open, setOpen] = useState(false);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const close = useCallback(() => { x.set(withSpring(0, spring)); setOpen(false); }, [x]);
  const settled = useCallback((value: boolean) => {
    setOpen(value);
    if (value) { if (openSwipeClose !== close) openSwipeClose?.(); openSwipeClose = close; swipeScrollAnchor.set(-1); }
    else if (openSwipeClose === close) { openSwipeClose = null; swipeScrollAnchor.set(null); }
  }, [close]);
  useEffect(() => () => { if (openSwipeClose === close) { openSwipeClose = null; swipeScrollAnchor.set(null); } }, [close]);
  const value = useMemo(() => ({ x, width: actionWidth, disabled, settled }), [x, actionWidth, disabled, settled]);
  useLayoutEffect(() => { actionWidth.set(width); }, [actionWidth, width]);
  useEffect(() => { if (disabled) x.set(withSpring(0, spring, finished => { if (finished) runOnJS(setOpen)(false); })); }, [disabled, x]);
  useEffect(() => { if (x.value < -width) x.set(withSpring(-width, spring)); }, [width, x]);
  const closeStart = useSharedValue(0);
  const closer = useMemo(() => Gesture.Race(
    Gesture.Pan().activeOffsetX([-8, 8]).failOffsetY([-12, 12])
      .onStart(() => { closeStart.set(x.value); })
      .onUpdate(event => { x.set(Math.max(-actionWidth.value, Math.min(0, closeStart.value + event.translationX))); })
      .onEnd(event => { const stay = swipeSettlesOpen(closeStart.value, x.value, event.velocityX); x.set(withSpring(stay ? -actionWidth.value : 0, spring)); runOnJS(settled)(stay); }),
    Gesture.Tap().maxDistance(10).onEnd((_event, success) => { if (success) { x.set(withSpring(0, spring)); runOnJS(settled)(false); } }),
  ), [actionWidth, closeStart, settled, x]);
  return <SwipeContext.Provider value={value}><View testID={`swipe-row-${label}`} onLayout={event => setRowWidth(event.nativeEvent.layout.width)}>
    <View style={styles.actions} accessibilityElementsHidden={!open || disabled} importantForAccessibility={open && !disabled ? 'auto' : 'no-hide-descendants'}>
      {actions.map((action, index) => <SwipeActionButton key={action.label} action={action} row={label} x={x} width={widths[index]!} textScale={textScale}
        before={widths.slice(index + 1).reduce((total, item) => total + item + ACTION_GAP, 0)} disabled={disabled || action.disabled || !open}
        onPress={() => { settled(false); x.set(withSpring(0, spring)); action.onPress(); }} />)}
    </View>
    <Animated.View style={style}>
      {children}
      {/* Open, the whole row answers: its handle may have slid out of view. A short move right or a tap closes it. */}
      {open && !disabled ? <GestureDetector gesture={closer}><Animated.View style={StyleSheet.absoluteFill} testID={`swipe-close-${label}`}
        accessible accessibilityRole="button" accessibilityLabel={`Cerrar acciones · ${label}`} onAccessibilityTap={close} /></GestureDetector> : null}
    </Animated.View>
  </View></SwipeContext.Provider>;
}
/** Each action appears as the row uncovers its own place: `before` is what has to be uncovered first. */
function SwipeActionButton({ action, before, disabled, onPress, row, textScale, width, x }: { action: SwipeAction; before: number; disabled: boolean; onPress: () => void; row: string; textScale: number; width: number; x: SharedValue<number> }) {
  const { colors } = useOwnlevelTheme(), reduceMotion = useReduceMotion();
  const appear = useAnimatedStyle(() => {
    const shown = interpolate(-x.value, [before + ACTION_GAP, before + ACTION_GAP + width], [0, 1], 'clamp');
    return { opacity: shown, transform: [{ scale: reduceMotion ? 1 : 0.7 + 0.3 * shown }] };
  });
  return <Animated.View style={[{ width, marginLeft: ACTION_GAP }, appear]}>
    <PressFeedback variant="control" radius={radius.button} testID={`swipe-${row}-${action.label}`} accessibilityRole="button" accessibilityLabel={`${action.label} · ${row}`}
      disabled={disabled} accessibilityState={{ disabled }} onPress={onPress}
      style={[styles.action, { backgroundColor: action.destructive ? colors.dangerSoft : colors.surfaceRaised }, action.disabled && styles.unavailable]}>
      {action.destructive ? <AppIcon name="trash" color={colors.danger} size={20} />
        : <AppText variant="caption" maxFontSizeMultiplier={textScale} numberOfLines={2} style={styles.actionText}>{action.label}</AppText>}
    </PressFeedback>
  </Animated.View>;
}
export function NativeDragHandle({ disabled, onTap, holdDelay = DRAG_DELAY, children, testID, ...props }: ViewProps & { disabled: boolean; onTap?: () => void; holdDelay?: number }) {
  const item = useContext(ItemContext), swipe = useContext(SwipeContext);
  const nativeScrollGesture = useContext(SessionDragScrollContext)?.gesture;
  if (!item) throw new Error('NativeDragHandle requires an item');
  const { list, id, scale } = item;
  const swipeStart = useSharedValue(0), pressedAt = useSharedValue(0);
  const gesture = useMemo(() => {
    const press = () => { 'worklet'; if (!list.active.value) scale.set(withTiming(PRESS_SCALE, { duration: 65 })); };
    const release = () => { 'worklet'; if (list.active.value !== id) scale.set(withSpring(1, spring)); };
    const pan = Gesture.Pan().withTestId(`drag-${testID}`).enabled(!disabled).activateAfterLongPress(holdDelay).shouldCancelWhenOutside(false)
      .onBegin(() => { pressedAt.set(gestureClock()); press(); }).onStart(event => {
        if (!isHoldActivation(pressedAt.value, gestureClock(), holdDelay)) { release(); return; }
        if (list.active.value || list.scroll?.owner.value || list.settling.value || list.base.value.some(key => !list.heights.value[key])) return;
        list.origin.set(itemTop(list.order.value, list.heights.value, id)); list.top.set(list.origin.value);
        list.delta.set(0); list.pointer.set(event.absoluteY); list.scrollStart.set(list.scroll?.y.value ?? 0);
        // Claim scrolling on the UI thread at lift, before the first vertical
        // movement can activate UIScrollView's pan. No JS/render round trip.
        list.scroll?.owner.set(id); list.active.set(id); scale.set(withSpring(LIFT_SCALE, spring)); runOnJS(list.lift)(id);
      }).onUpdate(event => {
        if (list.active.value !== id) return;
        list.pointer.set(event.absoluteY); list.delta.set(event.translationY);
        list.top.set(list.origin.value + event.translationY + (list.scroll?.y.value ?? 0) - list.scrollStart.value);
        list.order.set(dragOrder(list.order.value, list.heights.value, id, list.top.value));
      }).onFinalize((_event, success) => {
        if (list.active.value === id) {
          const next = [...list.order.value]; list.active.set(null); list.settling.set(true);
          if (list.scroll?.owner.value === id) list.scroll.owner.set(null);
          runOnJS(list.finish)(next, success);
        }
        release();
      });
    const tap = Gesture.Tap().withTestId(`tap-${testID}`).enabled(!disabled).maxDuration(Math.max(1, holdDelay - 1)).maxDistance(10)
      .onBegin(press).onEnd((_event, success) => {
        if (!success) return;
        // An open row closes on a tap first, like iOS lists; the tap does not also open or collapse it.
        if (swipe && swipe.x.value < 0) { swipe.x.set(withSpring(0, spring)); runOnJS(swipe.settled)(false); return; }
        if (onTap) runOnJS(onTap)();
      }).onFinalize(release);
    const horizontal = Gesture.Pan().withTestId(`swipe-${testID}`).enabled(Boolean(swipe && !swipe.disabled))
      .activeOffsetX([-14, 14]).failOffsetY([-10, 10]).onStart(() => { if (swipe) swipeStart.set(swipe.x.value); release(); })
      .onUpdate(event => { if (swipe) swipe.x.set(Math.max(-swipe.width.value, Math.min(0, swipeStart.value + event.translationX))); })
      .onEnd(event => {
        if (!swipe) return;
        const open = swipeSettlesOpen(swipeStart.value, swipe.x.value, event.velocityX); swipe.x.set(withSpring(open ? -swipe.width.value : 0, spring)); runOnJS(swipe.settled)(open);
      }).onFinalize((_event, success) => { if (swipe && !success) swipe.x.set(withSpring(0, spring)); release(); });
    // Native scrolling and the child recognizers may observe the same touch,
    // without cancelling each other. Only a held pan disables native scrolling;
    // an ordinary vertical move fails the hold and remains normal scrolling.
    if (nativeScrollGesture) {
      pan.simultaneousWithExternalGesture(nativeScrollGesture);
      horizontal.simultaneousWithExternalGesture(nativeScrollGesture);
    }
    return Gesture.Race(pan, horizontal, tap);
  }, [disabled, testID, list, id, scale, onTap, swipe, swipeStart, pressedAt, nativeScrollGesture, holdDelay]);
  return <GestureDetector gesture={gesture}><Animated.View accessible {...props} testID={testID} collapsable={false}
    onAccessibilityTap={onTap} accessibilityState={{ ...props.accessibilityState, disabled }}>{children}</Animated.View></GestureDetector>;
}
/** A ScrollView that hosts NativeReorderList: drag claims scrolling on the UI
 * thread (no React re-render toggles scrollEnabled mid-gesture). */
export function DragScrollView({ children, onScroll, onContentSizeChange, scrollEnabled = true, ...props }: ScrollViewProps & { children: ReactNode }) {
  const ref = useAnimatedRef<Animated.ScrollView>();
  const y = useSharedValue(0), contentHeight = useSharedValue(0), owner = useSharedValue<string | null>(null), enabled = useSharedValue(scrollEnabled);
  useEffect(() => { enabled.set(scrollEnabled); }, [enabled, scrollEnabled]);
  const gesture = useMemo(() => Gesture.Native(), []);
  const latest = useRef(onScroll);
  useLayoutEffect(() => { latest.current = onScroll; });
  const forward = useCallback((event: NativeScrollEvent) => { latest.current?.({ nativeEvent: event } as never); }, []);
  const handler = useAnimatedScrollHandler(event => { y.set(event.contentOffset.y); closeSwipeOnScroll(event.contentOffset.y); runOnJS(forward)(event); });
  const animatedProps = useAnimatedProps(() => ({ scrollEnabled: enabled.value && owner.value === null }));
  const value = useMemo(() => ({ ref, y, contentHeight, gesture, owner }), [ref, y, contentHeight, gesture, owner]);
  return <SessionDragScrollContext.Provider value={value}><GestureDetector gesture={gesture}>
    <Animated.ScrollView {...props} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} ref={ref} animatedProps={animatedProps} onScroll={handler} scrollEventThrottle={16}
      onContentSizeChange={(width, height) => { contentHeight.set(height); onContentSizeChange?.(width, height); }}>{children}</Animated.ScrollView>
  </GestureDetector></SessionDragScrollContext.Provider>;
}
const styles = StyleSheet.create({
  item: { shadowColor: '#000', shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  // Not clipped: the row slides to the edge of the screen instead of being cut at the margin.
  actions: { position: 'absolute', right: 0, top: 0, bottom: 0, flexDirection: 'row', alignItems: 'center' },
  action: { minHeight: sizes.touchTarget, borderRadius: radius.button, paddingHorizontal: spacing.xs, justifyContent: 'center', alignItems: 'center' },
  actionText: { textAlign: 'center' }, unavailable: { opacity: 0.4 },
  floating: { position: 'absolute', top: 0, left: -spacing.sm, right: -spacing.sm, borderRadius: radius.inner, borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  floatingFill: { borderRadius: radius.inner },
  separator: { position: 'absolute', left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth },
});

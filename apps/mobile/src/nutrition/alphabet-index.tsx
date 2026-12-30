import { useCallback, useEffect, useMemo, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';
import { initialWindowMetrics } from 'react-native-safe-area-context';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { AppIcon, AppText, GlassSurface, PressFeedback, brandTokens, radius, useOwnlevelTheme, useReduceMotion } from '@/design-system';
import { haptics } from '@/platform/haptics';
import { INITIALS } from './quick-library-model';

const LETTERS = INITIALS.split('');
/** What a row's values and buttons keep free on the right, past the screen margin, so the floating index never covers them. */
export const INDEX_ROW_INSET = 20;
/** The floating capsule: slim, a little away from the edge. The list and its dividers pass behind it. */
const CAPSULE = { width: 22, right: 5, padding: 6 };
const LETTER = { max: 16, min: 12 };
/** The device's own safe area: the one a sheet inherits also counts the tab bar it covers. */
const BOTTOM = Math.max(initialWindowMetrics?.insets.bottom ?? 0, brandTokens.space.xs);
/** Shorter than this (a sheet in a small window), the letters would not read: the index steps aside. */
const MIN_HEIGHT = LETTERS.length * LETTER.min + CAPSULE.padding * 2;
/** Touch area: wider than the letters, so the thumb finds the column without aiming, and still clear of the rows' «+». */
const TOUCH_WIDTH = 34;
const BUBBLE = 56;

/** The present letter closest to `index` (the next one wins a tie), or null when no letter has meals. */
export function nearestPresent(letters: readonly string[], present: ReadonlySet<string>, index: number): string | null {
  for (let step = 0; step < letters.length; step += 1) {
    const after = letters[index + step], before = letters[index - step];
    if (after !== undefined && present.has(after)) return after;
    if (before !== undefined && present.has(before)) return before;
  }
  return null;
}

/** What the native gesture calls back into: the current letters and jump, and the last letter chosen in this slide. */
class Scrub {
  private letters: readonly string[] = [];
  private present: ReadonlySet<string> = new Set();
  private onJump: (letter: string) => void = () => undefined;
  private setActive: (letter: string | null) => void = () => undefined;
  private last: string | null = null;
  update(letters: readonly string[], present: ReadonlySet<string>, onJump: (letter: string) => void, setActive: (letter: string | null) => void) {
    this.letters = letters; this.present = present; this.onJump = onJump; this.setActive = setActive;
  }
  pick(at: number) {
    const letter = nearestPresent(this.letters, this.present, at);
    if (!letter || letter === this.last) return;
    this.last = letter;
    haptics.selection();
    this.setActive(letter);
    this.onJump(letter);
  }
  release() { this.last = null; this.setActive(null); }
}

type IndexProps = {
  present: ReadonlySet<string>; onJump: (letter: string) => void;
  /** Said by VoiceOver for a letter with nothing under it («K, sin comidas»). */
  empty: string; testID: string;
};
const letterName = (letter: string) => letter === '#' ? 'números y símbolos' : letter;
const letterLabel = (letter: string, has: boolean, empty: string) => has ? `Ir a la letra ${letterName(letter)}` : `${letterName(letter)}, ${empty}`;

/**
 * The A–Z index of Rápido and Buscar, scrubbed like the iOS index: touch anywhere on it and slide; every letter crossed jumps
 * the list, with one selection tick per letter. It floats over the list as a slim glass capsule (#1016), anchored to the
 * bottom, so the list keeps going behind it and the pinned cards above stay clear. A bubble next to the finger says the letter,
 * so the thumb never covers what it chose. A letter without meals lands on the closest one with meals. The gesture is native
 * (Gesture Handler): the touch is read against the capsule itself, not the window, so a sheet still sliding in never shifts
 * the letters. Each letter stays its own button for VoiceOver.
 */
export function AlphabetIndex({ present, onJump, empty, testID }: IndexProps) {
  const { colors } = useOwnlevelTheme();
  const reduceMotion = useReduceMotion();
  const [active, setActive] = useState<string | null>(null), [fits, setFits] = useState(true);
  // Typing is the other way to find a meal: with the keyboard up the index leaves, instead of climbing over the search field.
  const [typing, setTyping] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setTyping(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setTyping(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const visible = fits && !typing;
  const top = useSharedValue(0), height = useSharedValue(0), area = useSharedValue(0), touchY = useSharedValue(0), shown = useSharedValue(0), index = useSharedValue(-1);

  // The gesture is built once per alphabet: rebuilding it mid-slide (every letter re-renders the column) would cancel the
  // finger. It reaches the current meals and jump through `scrub`, refreshed after each render.
  const [scrub] = useState(() => new Scrub());
  useEffect(() => { scrub.update(LETTERS, present, onJump, setActive); }, [scrub, present, onJump]);
  const pick = useCallback((at: number) => scrub.pick(at), [scrub]);
  const release = useCallback(() => scrub.release(), [scrub]);

  const count = LETTERS.length;
  const duration = brandTokens.motion.duration.fast;
  const gesture = useMemo(() => {
    const at = (y: number) => {
      'worklet';
      return Math.max(0, Math.min(count - 1, Math.floor((y - top.get()) / Math.max(1, height.get() / count))));
    };
    return Gesture.Pan().minDistance(0).shouldCancelWhenOutside(false)
      .onBegin(event => {
        touchY.set(event.y);
        shown.set(withTiming(1, { duration }));
        index.set(at(event.y));
        runOnJS(pick)(index.get());
      })
      .onUpdate(event => {
        touchY.set(event.y);
        const next = at(event.y);
        if (next === index.get()) return;
        index.set(next);
        runOnJS(pick)(next);
      })
      .onFinalize(() => {
        index.set(-1);
        shown.set(withTiming(0, { duration }));
        runOnJS(release)();
      });
  }, [count, duration, height, index, pick, release, shown, top, touchY]);

  const bubble = useAnimatedStyle(() => {
    const y = Math.max(0, Math.min(area.get() - BUBBLE, touchY.get() - BUBBLE / 2));
    return { opacity: shown.get(), transform: reduceMotion ? [{ translateY: y }] : [{ translateY: y }, { scale: 0.85 + 0.15 * shown.get() }] };
  });

  return <GestureDetector gesture={gesture}>
    <Animated.View style={[styles.touch, { bottom: BOTTOM }]} pointerEvents={visible ? 'auto' : 'none'} accessibilityLabel="Índice alfabético" testID={`${testID}-letters`}
      onLayout={event => { area.set(event.nativeEvent.layout.height); setFits(event.nativeEvent.layout.height >= MIN_HEIGHT); }}>
      {visible ? <>
        <View style={styles.capsule} onLayout={event => { const { y, height: h } = event.nativeEvent.layout; top.set(y + CAPSULE.padding); height.set(h - CAPSULE.padding * 2); }}>
          <GlassSurface style={[styles.glass, { borderColor: colors.border }]} testID={`${testID}-letters-glass`} />
          {LETTERS.map(letter => {
            const has = present.has(letter), on = letter === active;
            // Letters with meals read as text and the empty ones stay faint; only the one under the finger takes the accent.
            return <Pressable key={letter} accessibilityRole="button" accessibilityLabel={letterLabel(letter, has, empty)} accessibilityState={{ disabled: !has }} disabled={!has}
              onPress={() => onJump(letter)} style={[styles.letter, on && { backgroundColor: colors.action }]} testID={`${testID}-letter-${letter}`}>
              <AppText numeric variant="caption" style={[styles.glyph, { color: on ? colors.onAction : has ? colors.text : colors.textMuted }, !has && styles.faint]}>{letter}</AppText>
            </Pressable>;
          })}
        </View>
        <Animated.View pointerEvents="none" style={[styles.bubble, bubble]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <GlassSurface style={styles.bubbleGlass} visible={active !== null}>
            <AppText numeric variant="title1" style={{ color: colors.primary }}>{active ?? ''}</AppText>
          </GlassSurface>
        </Animated.View>
      </> : null}
    </Animated.View>
  </GestureDetector>;
}

/** Large text: 28 letters stop reading as an alphabet at the edge. The same letters open on request, in a grid of full targets. */
export function AlphabetPicker({ present, onJump, empty, testID }: IndexProps) {
  const { colors } = useOwnlevelTheme();
  const [open, setOpen] = useState(false);
  return <View style={styles.picker} testID={`${testID}-letters-compact`}>
    <PressFeedback variant="text" accessibilityRole="button" accessibilityLabel="Ir a letra" accessibilityState={{ expanded: open }} onPress={() => setOpen(value => !value)} style={styles.goto} testID={`${testID}-letters-toggle`}>
      <AppText variant="subheadline" style={[styles.glyph, { color: colors.primary }]}>Ir a letra</AppText>
      <View style={open ? styles.flip : null}><AppIcon name="chevronDown" size={17} color={colors.primary} /></View>
    </PressFeedback>
    {open ? <View style={styles.grid}>{LETTERS.map(letter => {
      const has = present.has(letter);
      return <PressFeedback key={letter} variant="control" radius={radius.full} accessibilityRole="button" accessibilityLabel={letterLabel(letter, has, empty)} accessibilityState={{ disabled: !has }} disabled={!has}
        onPress={() => { setOpen(false); onJump(letter); }} style={styles.gridLetter} testID={`${testID}-letter-${letter}`}>
        <AppText numeric variant="subheadline" style={[styles.glyph, { color: has ? colors.primary : colors.textMuted }, !has && styles.faint]}>{letter}</AppText>
      </PressFeedback>;
    })}</View> : null}
  </View>;
}

const styles = StyleSheet.create({
  touch: { position: 'absolute', right: 0, top: brandTokens.space.xs, width: TOUCH_WIDTH, justifyContent: 'flex-end' },
  capsule: { alignSelf: 'flex-end', marginRight: CAPSULE.right, width: CAPSULE.width, paddingVertical: CAPSULE.padding, flexShrink: 1 },
  glass: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: CAPSULE.width / 2, borderWidth: StyleSheet.hairlineWidth },
  letter: { flexShrink: 1, flexGrow: 0, flexBasis: LETTER.max, minHeight: LETTER.min, marginHorizontal: 2, borderRadius: LETTER.max / 2, alignItems: 'center', justifyContent: 'center' },
  glyph: { fontWeight: '600' }, faint: { opacity: 0.4 },
  bubble: { position: 'absolute', top: 0, right: TOUCH_WIDTH + 12, width: BUBBLE, height: BUBBLE },
  bubbleGlass: { width: BUBBLE, height: BUBBLE, borderRadius: BUBBLE / 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  picker: { gap: brandTokens.space.xxs }, goto: { flexDirection: 'row', alignItems: 'center', gap: brandTokens.space.xxs, minHeight: brandTokens.layout.minTouch, alignSelf: 'flex-start' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' }, gridLetter: { minWidth: brandTokens.layout.minTouch, minHeight: brandTokens.layout.minTouch, alignItems: 'center', justifyContent: 'center' },
  flip: { transform: [{ rotate: '180deg' }] },
});

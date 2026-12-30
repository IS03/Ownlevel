import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { AppIcon, AppText, GlassSurface, brandTokens, radius, spacing, useOwnlevelTheme, useReduceMotion } from '@/design-system';

export type SessionHeaderScroll = { y: number; anchor: number; direction: number; compact: boolean; controls: boolean };
export const INITIAL_SESSION_HEADER: SessionHeaderScroll = { y: 0, anchor: 0, direction: 0, compact: false, controls: true };
export function advanceSessionHeader(previous: SessionHeaderScroll, rawY: number, titleBottom: number, maxY = Infinity): SessionHeaderScroll {
  'worklet';
  const y = Math.min(Math.max(0, maxY), Math.max(0, rawY));
  if (y <= titleBottom) return { y, anchor: y, direction: 0, compact: false, controls: true };
  if (!previous.compact) return { y, anchor: y, direction: 1, compact: true, controls: false };
  const delta = y - previous.y, direction = delta === 0 ? previous.direction : delta > 0 ? 1 : -1;
  const anchor = direction === previous.direction ? previous.anchor : previous.y;
  const controls = Math.abs(y - anchor) >= 8 ? direction < 0 : previous.controls;
  return { y, anchor, direction, compact: true, controls };
}
/**
 * Where the scroll rests when a section title was left half under the header (#884): the whole title if most of it shows, none of it
 * otherwise. Null = nothing to correct. `y` is the raw offset; the title is measured in the scroll's content.
 */
export function settleSectionTitle(y: number, title: { top: number; bottom: number }, headerHeight: number, maxY: number): number | null {
  'worklet';
  const edge = y + headerHeight;
  // One point of tolerance: the settled position itself must not ask for another correction.
  if (y <= 0 || y >= maxY || edge <= title.top + 1 || edge >= title.bottom - 1) return null;
  const shown = title.top - headerHeight, hidden = title.bottom - headerHeight;
  return edge - title.top > title.bottom - edge && hidden <= maxY ? hidden : Math.max(0, shown);
}
export function SessionScrollHeader({ title, clock, compact, controls, pinned, disabled, top, completed, total, onBack, onCancel, onFinish, onHeight }: {
  title: string; clock: ReactNode; compact: boolean; controls: boolean; pinned: boolean; disabled: boolean; top: number; completed: number; total: number;
  onBack: () => void; onCancel: () => void; onFinish: () => void; onHeight: (height: number) => void;
}) {
  const { colors } = useOwnlevelTheme(), reduce = useReduceMotion(), { fontScale, width } = useWindowDimensions();
  const visible = !compact || controls || pinned || reduce;
  const fade = useAnimatedStyle(() => ({ opacity: withTiming(visible ? 1 : 0, { duration: reduce ? 0 : brandTokens.motion.duration.fast }) }), [visible, reduce]);
  // Both pills with their words take 72 pt of icons and padding plus 148 pt of text at the base size. When that no longer fits, going
  // back keeps only its arrow (and its name for VoiceOver). «Finalizar», 70 pt at the base size, grows as far as the rest of the row.
  const rowWidth = width - 2 * spacing.lg, arrowOnly = 72 + 148 * fontScale > rowWidth, finishScale = Math.max(1, (rowWidth - 2 * 44 - spacing.lg) / 70);
  // Same glass pills expanded and compact (SS1/SS2); they size to their content so nothing clips.
  const back = <GlassSurface interactive visible={visible} style={styles.pill}><Animated.View style={fade}><Pressable accessibilityRole="button" accessibilityLabel="Volver a Entrenar" onPress={onBack} style={[styles.button, arrowOnly ? styles.backArrow : styles.backButton]}>
    <AppIcon name="chevronLeft" size={20} color={colors.textMuted} />{arrowOnly ? null : <AppText variant="body">Entrenar</AppText>}
  </Pressable></Animated.View></GlassSurface>;
  const finish = <GlassSurface interactive visible={visible} style={styles.pill}><Animated.View style={[styles.actions, fade]}>
    <Pressable accessibilityRole="button" accessibilityLabel="Cancelar entrenamiento" accessibilityState={{ disabled }} disabled={disabled} onPress={onCancel} style={styles.trash}><AppIcon name="trash" size={20} color={disabled ? colors.textMuted : colors.danger} /></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Finalizar entrenamiento" accessibilityState={{ disabled }} disabled={disabled} onPress={onFinish} style={[styles.button, styles.finishButton]}><AppText variant="label" maxFontSizeMultiplier={finishScale} style={{ color: disabled ? colors.textMuted : colors.primary }}>Finalizar</AppText></Pressable>
  </Animated.View></GlassSurface>;
  const hidden = { pointerEvents: visible ? 'auto' as const : 'none' as const, accessibilityElementsHidden: !visible, importantForAccessibility: visible ? 'auto' as const : 'no-hide-descendants' as const };
  // With large text the controls take the whole width: the title gives them its place and the time keeps a line of its own, always there
  // so the bar never changes height.
  const large = fontScale > 1.3;
  const row = <View style={styles.row}>
    <View testID="session-header-back" {...hidden}>{back}</View>
    <View style={styles.spacer} />
    <View testID="session-header-actions" {...hidden}>{finish}</View>
    {compact && !(large && visible) ? <View pointerEvents="none" style={[styles.title, { paddingHorizontal: visible ? 128 : spacing.lg }]}><AppText maxFontSizeMultiplier={finishScale} numberOfLines={1} variant="headline">{title}</AppText>{large ? null : clock}</View> : null}
  </View>;
  const ratio = Math.min(1, Math.max(0, completed / Math.max(1, total)));
  return <View testID="session-scroll-header" style={[styles.overlay, { paddingTop: top, backgroundColor: colors.background }, compact && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]} onLayout={event => onHeight(event.nativeEvent.layout.height)}>
    {row}
    {large ? <View testID="session-header-clock" pointerEvents="none" style={[styles.clock, { minHeight: Math.round(20 * fontScale) }]}>{compact ? clock : null}</View> : null}
    {compact ? <View accessible accessibilityRole="progressbar" accessibilityLabel="Progreso del entrenamiento compacto" accessibilityValue={{ min: 0, max: Math.max(1, total), now: completed }} style={[styles.track, { backgroundColor: colors.surfaceRaised }]}><View style={{ height: '100%', width: `${ratio * 100}%`, backgroundColor: colors.primary }} /></View> : <View style={styles.track} />}
  </View>;
}
const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 5 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingHorizontal: spacing.lg }, spacer: { flex: 1 },
  title: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  clock: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg },
  actions: { flexDirection: 'row', alignItems: 'center' },
  button: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: spacing.xs }, backButton: { paddingLeft: spacing.sm, paddingRight: spacing.md }, backArrow: { minWidth: 44, justifyContent: 'center' }, finishButton: { paddingRight: spacing.md },
  trash: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }, pill: { borderRadius: radius.full, overflow: 'hidden' }, track: { height: 3 },
});

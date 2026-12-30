import { useRouter } from 'expo-router';
import { insightsSessionHref } from '@/insights/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring } from 'react-native-reanimated';
import { SafeAreaView, initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SessionDetailDto, SessionFinishedDto } from '@/api/active-session';
import type { SessionSummaryDto, SessionSummaryLoader } from '@/api/session-summary';
import { AnimatedNumber, LinkRow, AppIcon, AppText, GlassSurface, Heading, ScrollEdgeBlur, brandTokens, pressedStyle, useHeroSurface, useOwnlevelTheme, useReduceMotion } from '@/design-system';
import { figuresFitInRow, useMeasuredWidth } from '@/progress/figure-layout';
import { atmosphere, glowGradient } from '@/design-system/atmosphere';
import { haptics, triggerHaptic } from '@/platform/haptics';
import { FeelingDots } from './feeling-dots';
import { RecordedTrainingFeelings } from './recorded-training-feelings';
import type { FeelingsResponse } from '../../../../src/lib/mobile-api/training-feelings-contract';
import type { FinishWeek } from './finish-week';
import { FinishWeekIntro } from './finish-week-intro';
import { volumeLabel } from './history-model';
import { postWorkoutModel, type PostWorkoutHero, type PostWorkoutModel } from './post-workout-model';
import { revisitModel } from './session-revisit-model';

export type FinishWeekLoader = () => Promise<FinishWeek | null>;
const { fast, base } = brandTokens.motion.duration;
const spring = brandTokens.motion.spring;

type PostWorkoutProps = {
  feelings?: FeelingsResponse['values'];
  finished: SessionFinishedDto; detail?: SessionDetailDto; readSummary?: SessionSummaryLoader; readWeek?: FinishWeekLoader;
  onHome: () => void; onViewSession: () => void;
};
/** Standalone presentation, for a finish confirmed outside the finish sheet (e.g. a recovered intent). */
export function PostWorkoutScreen(props: PostWorkoutProps) {
  return <Modal visible presentationStyle="fullScreen" animationType="fade" onRequestClose={props.onViewSession}><PostWorkoutContent {...props} /></Modal>;
}

/** Shares of the row: «1 h 04 min» needs the most, a number of sets the least. */
const COLUMNS = { sets: 3, duration: 6, volume: 4 };
/** The volume without its unit, which goes in the label. */
const volumeNumber = (value: number) => (volumeLabel(value) ?? '0 kg').replace(/\s?kg$/, '');

function formatLoad(value: number) {
  const [whole, decimal] = String(Math.round(value * 100) / 100).split('.');
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (decimal ? `,${decimal}` : '');
}
/** The record counts up from the previous mark; whole steps (or half steps for decimal loads) read as real marks. With `load`, the reps count. */
function RecordMark({ from, to, unit, reps, load, color, still }: { from: number; to: number; unit: string; reps: number; load?: number; color: string; still: boolean }) {
  const whole = Number.isInteger(from) && Number.isInteger(to);
  const mark = (value: number) => value === to || value === from ? value : whole ? Math.round(value) : Math.round(value * 2) / 2;
  return <AnimatedNumber value={to} places={whole ? 0 : 1} countFrom={still ? undefined : from} delay={220} format={value => load === undefined ? `${formatLoad(mark(value))} ${unit} × ${reps}` : `${formatLoad(load)} ${unit} × ${mark(value)}`}
    variant="largeTitle" style={{ color }} testID="post-workout-mark" />;
}

/**
 * Sets, duration and volume, compact and with the same weight, on the page itself: the only block that stands out is a real record
 * (#1015). The volume has its place from the start, so the row does not move when the summary brings it. With large text or little
 * width each figure takes a line. The sets and the volume count up once; VoiceOver reads the whole of it as one line.
 */
function SummaryFigures({ model, still }: { model: PostWorkoutModel; still: boolean }) {
  const { duration, sets, volumeKg } = model.figures;
  const { colors } = useOwnlevelTheme(), { width, fontScale, onLayout } = useMeasuredWidth();
  const share = width / (COLUMNS.sets + COLUMNS.duration + COLUMNS.volume);
  const fits = (text: string | null, column: number) => !text || figuresFitInRow({ texts: [text], width: share * column - brandTokens.space.sm - brandTokens.space.xs, fontScale, variant: 'title2' });
  const inRow = fits(duration, COLUMNS.duration) && fits(volumeKg === null ? null : volumeNumber(volumeKg), COLUMNS.volume);
  const figure = (column: number, first = false) => inRow ? [styles.figure, { flex: column }, !first && [styles.figureNext, { borderLeftColor: colors.border }]] : styles.figureLine;
  return <View accessible accessibilityLabel={model.line} onLayout={onLayout} style={inRow ? styles.figures : styles.figureLines} testID="post-workout-line">
    <View style={figure(COLUMNS.sets, true)}>
      <AnimatedNumber value={sets} format={formatLoad} countFromZero={!still} variant="title2" testID="post-workout-sets" />
      <AppText muted variant="caption">{sets === 1 ? 'serie' : 'series'}</AppText>
    </View>
    {duration ? <View style={figure(COLUMNS.duration)} testID="post-workout-duration">
      <AppText numeric variant="title2">{duration}</AppText><AppText muted variant="caption">duración</AppText>
    </View> : null}
    {volumeKg !== null ? <Animated.View entering={FadeIn.duration(fast)} style={figure(COLUMNS.volume)} testID="post-workout-volume">
      <AnimatedNumber value={volumeKg} format={volumeNumber} countFromZero={!still} variant="title2" /><AppText muted variant="caption">kg de volumen</AppText>
    </Animated.View> : inRow ? <View style={{ flex: COLUMNS.volume }} /> : null}
  </View>;
}

/**
 * The record or improvement, only when true. A record sits on the brand gradient and pops (trophy, haptic and count-up); its text is
 * all `onHero`, the one color that reads on it. An improvement stays on Progreso's band, with the theme's own colors.
 */
function HeroCard({ hero }: { hero: PostWorkoutHero }) {
  const reduced = useReduceMotion(), { colors, isDark } = useOwnlevelTheme(), { surface, onHero } = useHeroSurface();
  const trophy = useSharedValue(reduced ? 1 : 0);
  const record = hero.kind === 'record';
  useEffect(() => {
    if (!record) { trophy.set(1); return; }
    const timer = setTimeout(() => triggerHaptic('personalRecord'), 260);
    if (!reduced) trophy.set(withDelay(200, withSequence(withSpring(1.3, { ...spring, stiffness: 320 }), withSpring(1, spring))));
    return () => clearTimeout(timer);
  }, [record, reduced, trophy]);
  const icon = useAnimatedStyle(() => ({ transform: [{ scale: trophy.get() }] }));
  return <Animated.View entering={reduced ? FadeIn.duration(fast) : FadeInDown.delay(60).springify().damping(spring.damping).stiffness(spring.stiffness)}
    style={[styles.hero, record ? surface : [styles.heroBorder, { backgroundColor: colors.surfaceRaised, borderColor: colors.border, experimental_backgroundImage: glowGradient(atmosphere[isDark ? 'dark' : 'light'].band) }]]}
    testID={`post-workout-hero-${hero.kind}`}>
    <View style={styles.heroTitle}>
      <Animated.View style={icon}><AppIcon name={record ? 'trophy' : 'progress'} color={record ? onHero : colors.textMuted} size={20} /></Animated.View>
      <AppText variant="headline" style={{ color: record ? onHero : colors.text }}>{hero.title}</AppText>
    </View>
    {hero.kind === 'record' ? <>
      <AppText variant="headline" style={[styles.soft, { color: onHero }]}>{hero.name}</AppText>
      <RecordMark {...hero.count} color={onHero} still={reduced} />
      <AppText numeric variant="footnote" style={{ color: onHero }}>{[hero.before, hero.more].filter(Boolean).join(' ')}</AppText>
    </> : <>
      <AppText muted variant="headline" style={styles.soft}>{hero.count}</AppText>
      <AppText variant="title2">{hero.names}</AppText>
      {hero.rest ? <AppText muted variant="footnote">{hero.rest}</AppText> : null}
    </>}
  </Animated.View>;
}

/** «Listo» in the fixed bar: compact, always reachable while the receipt scrolls (Glass: a control). */
function DoneButton({ onPress }: { onPress: () => void }) {
  const { colors } = useOwnlevelTheme(), reduceMotion = useReduceMotion();
  return <GlassSurface interactive style={styles.done}>
    <Pressable accessibilityRole="button" accessibilityLabel="Listo" onPress={onPress} hitSlop={6} testID="post-workout-done"
      style={({ pressed }) => [styles.done, styles.donePress, pressedStyle(pressed, reduceMotion)]}>
      <AppText variant="headline" style={{ color: colors.primary }}>Listo</AppText>
    </Pressable>
  </GlassSurface>;
}

const RULE = 'Cada ejercicio se compara con la última vez que lo hiciste con el mismo modo de carga. Comparaciones, en Progreso, mira además el implemento y la variante, así que puede leer distinto.';

/**
 * SF2/SF3 · the confirmed receipt. The week intro plays first; as it leaves, the page comes up: the routine's name, the
 * record or improvement block (only when true), every exercise with how it went against the last time, what was added to
 * the routine and the feelings. Auxiliary reads never gate success or manufacture empty or zero values.
 */
export function PostWorkoutContent({ finished, detail, readSummary, readWeek, onHome, onViewSession, feelings }: PostWorkoutProps) {
  const reduced = useReduceMotion(), { colors } = useOwnlevelTheme();
  const { fontScale } = useWindowDimensions();
  const [summary, setSummary] = useState<SessionSummaryDto>();
  const router = useRouter();
  const insights = insightsSessionHref(finished.sessionId, finished.logDate);
  const [week, setWeek] = useState<FinishWeek | null | undefined>(undefined);
  const [intro, setIntro] = useState(Boolean(readWeek)), [revealed, setRevealed] = useState(!readWeek);
  const model = postWorkoutModel(finished, summary, detail);
  const exercises = detail?.session.id === finished.sessionId ? revisitModel(detail, summary).exercises : null;
  const [scrolled, setScrolled] = useState(false);
  const [compact, setCompact] = useState(false), [barHeight, setBarHeight] = useState(brandTokens.layout.minTouch + brandTokens.space.md);
  const titleBottom = useRef(0), leaving = useRef(false);
  const done = useCallback(() => { if (leaving.current) return; leaving.current = true; onHome(); }, [onHome]);
  // The top is owned here, outside the scroll: inside the finish sheet's transparent modal the native measurement can come
  // late, so the device's own inset is the floor (portrait only). Nothing can then sit under the Dynamic Island.
  const insets = useSafeAreaInsets();
  const top = Math.max(insets.top, initialWindowMetrics?.insets.top ?? 0);
  useEffect(() => { AccessibilityInfo.announceForAccessibility(model.announcement); }, [model.announcement]);
  useEffect(() => {
    if (!readSummary) return;
    const abort = new AbortController();
    void Promise.resolve().then(() => readSummary(abort.signal)).then(result => {
      if (!abort.signal.aborted && result.status === 'ok' && result.data.sessionId === finished.sessionId) setSummary(result.data);
    }).catch(() => undefined);
    return () => abort.abort();
  }, [finished.sessionId, readSummary]);
  useEffect(() => {
    if (!readWeek) return;
    let live = true;
    void readWeek().then(value => { if (live) setWeek(value); }, () => { if (live) setWeek(null); });
    return () => { live = false; };
  }, [readWeek]);
  const reveal = useCallback(() => setRevealed(true), []), endIntro = useCallback(() => setIntro(false), []);
  const enter = (step: number) => reduced ? FadeIn.duration(fast) : FadeInDown.delay(step * 45).duration(base);
  const rows = exercises ? model.rows.filter(row => row.kind === 'added') : model.rows;
  // The device's own safe area, measured natively: the inherited insets include the tab bar, which this full screen covers.
  return <SafeAreaView edges={['bottom']} style={[styles.screen, { backgroundColor: colors.background, paddingTop: top }]} testID="post-workout-screen">
    {revealed ? <>
      <Animated.View entering={enter(0)} onLayout={event => setBarHeight(event.nativeEvent.layout.height)} style={[styles.bar, scrolled && { borderBottomColor: colors.border }]} testID="post-workout-bar">
        {compact ? <Animated.View entering={FadeIn.duration(fast)} exiting={FadeOut.duration(fast)} style={styles.compactTitle} testID="post-workout-compact-title">
          <AppText variant="headline" numberOfLines={fontScale > 1.3 ? undefined : 1}>{model.title}</AppText>
          <AppText muted numeric variant="caption" numberOfLines={fontScale > 1.3 ? undefined : 1}>{model.compactLine}</AppText>
        </Animated.View> : <View style={styles.flex} />}
        <DoneButton onPress={done} />
      </Animated.View>
      <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false} scrollEventThrottle={16} onScroll={event => {
          const y = Math.max(0, event.nativeEvent.contentOffset.y);
          setScrolled(y > 0);
          setCompact(titleBottom.current > 0 && y >= titleBottom.current);
        }}
        contentContainerStyle={styles.content} testID="post-workout-scroll">
        <Animated.View entering={enter(0)} style={styles.header} testID="post-workout-large-header" onLayout={event => { titleBottom.current = event.nativeEvent.layout.y + event.nativeEvent.layout.height; }}>
          <Heading>{model.title}</Heading>
          <AppText muted numeric variant="subheadline" accessibilityElementsHidden importantForAccessibility="no">{model.figures.day}</AppText>
          <SummaryFigures model={model} still={reduced} />
        </Animated.View>
        {model.hero ? <HeroCard hero={model.hero} /> : null}
        {exercises?.length ? <View testID="post-workout-exercises">
          <Animated.View entering={enter(2)} style={styles.sectionRow}>
            <AppText muted variant="footnote" style={[styles.section, styles.flex]}>Ejercicios</AppText>
            {/* These marks are the receipt's own rule, not Insights' comparison: one tap away, only when there are marks. */}
            {exercises.some(exercise => exercise.status) ? <Pressable accessibilityRole="button" accessibilityLabel="Cómo se comparan los ejercicios" hitSlop={8}
              onPress={() => { haptics.selection(); Alert.alert('Cómo se comparan', RULE, [{ text: 'Listo', style: 'cancel' }]); }}
              style={styles.info} testID="post-workout-rule">
              <AppIcon name="info" color={colors.textMuted} size={17} />
            </Pressable> : null}
          </Animated.View>
          {exercises.map((exercise, index) => {
            const status = exercise.status, record = status?.kind === 'record';
            return <Animated.View key={exercise.id} entering={enter(3 + index)}
              style={[styles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]} testID={`post-workout-exercise-${exercise.id}`}>
              <View style={styles.flex}>
                <AppText variant="headline" style={exercise.done ? null : { color: colors.textMuted }}>{exercise.name}</AppText>
                <AppText muted numeric variant="footnote">{exercise.line}</AppText>
              </View>
              {status ? <Animated.View entering={FadeIn.duration(base)} style={styles.status}>
                {record ? <AppIcon name="trophy" color={colors.primary} size={15} /> : null}
                <AppText numeric variant="subheadline" style={[{ color: record ? colors.primary : status.kind === 'improved' ? colors.text : colors.textMuted }, record && styles.strong, styles.right]}>
                  {status.label}</AppText></Animated.View> : null}
            </Animated.View>;
          })}
        </View> : null}
        {rows.length ? <View testID="post-workout-rows">
          {rows.map((row, index) => <Animated.View key={row.id} entering={enter(4 + (exercises?.length ?? 0) + index)}
            style={[styles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]} testID={`post-workout-row-${row.kind}`}>
            <View style={styles.lead}>{row.kind === 'improvement' ? <AppText muted variant="title2" accessibilityLabel="Mejoró">↗</AppText>
              : <AppIcon name="plus" color={colors.textMuted} size={20} />}</View>
            <View style={styles.flex}><AppText variant="headline">{row.title}</AppText><AppText muted numeric variant="footnote">{row.detail}</AppText></View>
          </Animated.View>)}
        </View> : null}
        {model.feelings.length || model.note ? <Animated.View entering={enter(5 + (exercises?.length ?? 0))} style={[styles.feelings, { backgroundColor: colors.surfaceRaised }]} testID="post-workout-feelings">
          {model.feelings.length ? <View style={styles.feelingRow}>{model.feelings.map(feeling => <FeelingDots key={feeling.key} feeling={feeling} />)}</View> : null}
          {model.note ? <AppText style={styles.italic}>“{model.note}”</AppText> : null}
        </Animated.View> : null}
        {feelings ? <RecordedTrainingFeelings values={feelings} session={{ startedAt: finished.startedAt, endedAt: finished.endedAt }} /> : null}
        {feelings && finished.routineId && finished.routineAdditions === undefined ? <AppText muted variant="footnote">El detalle de lo agregado a la rutina no está disponible en esta confirmación. Podés revisar tu rutina.</AppText> : null}
        <View testID="post-workout-links">
          <LinkRow label="Ver sesión" onPress={onViewSession} />
          {/* Facts of this session only, read when it opens: nothing about all-time relations runs at the end of a workout. */}
          {insights ? <LinkRow label="Ver qué cambió" onPress={() => {
            router.replace({ pathname: '/(tabs)/train/history/[id]', params: { id: finished.sessionId } });
            router.push(insights);
          }} /> : null}
        </View>
      </ScrollView>
      <View pointerEvents="none" style={styles.edge}><ScrollEdgeBlur visible={scrolled} height={barHeight + brandTokens.space.md} fade={brandTokens.space.md} testID="post-workout-edge" /></View>
    </> : null}
    {intro ? <FinishWeekIntro week={week} onLeave={reveal} onDone={endIntro} /> : null}
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  figures: { flexDirection: 'row', marginTop: brandTokens.space.md }, figure: { gap: brandTokens.space.xxs, paddingRight: brandTokens.space.xs },
  figureNext: { borderLeftWidth: StyleSheet.hairlineWidth, paddingLeft: brandTokens.space.sm },
  figureLines: { marginTop: brandTokens.space.md, gap: brandTokens.space.sm }, figureLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: brandTokens.space.xs },
  screen: { flex: 1 }, flex: { flex: 1 }, italic: { fontStyle: 'italic' }, soft: { fontWeight: '500' }, strong: { fontWeight: '600' }, right: { textAlign: 'right' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: brandTokens.space.sm, paddingHorizontal: brandTokens.space.md, paddingVertical: brandTokens.space.xs,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'transparent', zIndex: 2 },
  compactTitle: { flex: 1, minWidth: 0 }, edge: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1 },
  done: { borderRadius: brandTokens.radius.full, minHeight: brandTokens.layout.minTouch, justifyContent: 'center' },
  donePress: { paddingHorizontal: brandTokens.space.md },
  content: { paddingHorizontal: brandTokens.space.md, paddingTop: brandTokens.space.xs, paddingBottom: brandTokens.space.xl, gap: brandTokens.space.xl },
  header: { gap: brandTokens.space.xxs },
  hero: { borderRadius: brandTokens.radius.card, padding: brandTokens.layout.cardPadding, gap: brandTokens.space.xxs },
  heroBorder: { borderWidth: StyleSheet.hairlineWidth },
  heroTitle: { flexDirection: 'row', alignItems: 'center', gap: brandTokens.space.xs, marginBottom: brandTokens.space.xxs },
  sectionRow: { flexDirection: 'row', alignItems: 'center', marginBottom: brandTokens.space.xxs },
  section: { fontWeight: '600' },
  info: { minWidth: brandTokens.layout.minTouch, minHeight: brandTokens.layout.minTouch, alignItems: 'flex-end', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: brandTokens.space.sm, paddingVertical: brandTokens.space.sm, minHeight: 56 },
  lead: { width: 20, alignItems: 'center' }, status: { flexShrink: 1, maxWidth: '45%', flexDirection: 'row', alignItems: 'center', gap: brandTokens.space.xxs },
  feelings: { borderRadius: brandTokens.radius.inner, padding: brandTokens.space.md, gap: brandTokens.space.sm },
  feelingRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: brandTokens.space.xl, rowGap: brandTokens.space.sm },
});

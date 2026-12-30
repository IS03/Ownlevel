import { useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import type {MetricDefinition} from '@/api/metric-definitions';
import type {QuickMetricTap} from './use-home-metric-entry';
import {NutritionCalorieRing} from '@/nutrition/day-rings';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';

import type { HistoryDay } from '@/api/history';
import type { NutritionDayMetric } from '@/api/nutrition-day';
import {
  AppIcon,
  AppText,
  BlockError,
  brandTokens,
  PressFeedback,
  SkeletonBlock,
  pressedStyle,
  radius,
  spacing,
  useOwnlevelTheme,
  useReduceMotion,
  type AppIconName,
  useTweenedNumber, Skeleton } from '@/design-system';

import { metricValue } from '@/nutrition/day-content';

import { homeMetrics, type HomeMetricChoice } from './home-preferences';
import type { HomeResource } from './home-resource';
import { homeMetricIcon } from './home-metric-icons';
import { HomeSection, StaleNote, useHomeGutter } from './home-ui';
import { isPrivateMetric, useHomePrivacy } from './home-view';

/** Only daily metrics: weight and body measurements live in Progreso (Cuerpo). */
export type HomeRegisterTarget = { kind: 'metric'; metric: NutritionDayMetric; date: string; quick?:QuickMetricTap } | { kind: 'more' };

/** The active metrics Inicio shows, in its own order (all of them, in Nutrición's, until the user chooses). The viewport, not the data, is limited. */
export function registerMetrics(day: HistoryDay | undefined, choice: HomeMetricChoice | null = null): NutritionDayMetric[] {
  if (!day || day.metrics.status !== 'ok') return [];
  return homeMetrics(day.metrics.data.metrics.filter(metric => metric.isActive), choice);
}

/** One shortcut: a 48 pt circle, its name and today's state; a check badge when it is logged today. */
export function RegisterCircle({ detail, done, glass, icon, label, onPress, testID, width, onLongPress, pending=false, disabled=false, ring, quick=false }: {
  detail: string | null; done: boolean; glass: boolean; icon: AppIconName; label: string; onPress: () => void; testID?: string; width: number;
  onLongPress?:()=>void;pending?:boolean;disabled?:boolean;ring?:React.ReactNode;quick?:boolean;
}) {
  const { colors, isDark, scheme } = useOwnlevelTheme();
  const reduceMotion = useReduceMotion();
  const image = pending?<ActivityIndicator size="small" color={colors.primary}/>:<AppIcon color={colors.textMuted} name={icon} size={20} />;
  const touch = {
    accessibilityHint: quick?'Un toque suma tu porción. Mantené apretado para cargar otro valor.':done ? 'Ya lo registraste hoy' : 'Abre la carga de hoy',
    accessibilityLabel: detail ? `${label}, ${detail}` : label,
    accessibilityRole: 'button' as const,
    accessibilityState: { checked: done,busy:pending,disabled },
    disabled, onLongPress, onPress, testID,
  };
  const content = (
    <>
      <View style={styles.circleWrap}>
        {/* QA: the progress ring lives inside the glass, so the interactive glass carries it when it stretches on touch instead of
            leaving an empty or filled circle behind. */}
        {glass ? <GlassView colorScheme={isDark ? 'dark' : 'light'} glassEffectStyle="regular" isInteractive={!reduceMotion} style={styles.circle} testID={`${testID}-glass`}>
          {ring ? <View pointerEvents="none" style={StyleSheet.absoluteFill} testID={`${testID}-ring-layer`}>{ring}</View> : null}{image}</GlassView>
          : <View style={[styles.circle, { backgroundColor: colors.surface, borderWidth: 1, borderColor: scheme.outline }]}>
            {ring ? <View pointerEvents="none" style={StyleSheet.absoluteFill} testID={`${testID}-ring-layer`}>{ring}</View> : null}{image}</View>}
        {done ? (
          <View style={[styles.badge, { backgroundColor: colors.background }]}>
            <AppIcon color={colors.primary} name="check" size={17} />
          </View>
        ) : null}
        {/* Quick entry: one tap adds the portion. A small "+" says so before the first tap. */}
        {quick ? (
          <View style={[styles.quickBadge, { backgroundColor: colors.background, borderColor: colors.border }]} testID={`${testID}-quick`}>
            <AppIcon color={colors.textMuted} name="plus" size={13} />
          </View>
        ) : null}
      </View>
      <AppText style={styles.label} variant="subheadline">{label}</AppText>
      {detail === null ? <Skeleton style={styles.detailLoading}><SkeletonBlock height={14} width={40} /></Skeleton> : (
        <AppText muted numeric style={styles.detail} variant="footnote">{detail}</AppText>
      )}
    </>
  );
  // Liquid Glass: the interactive glass is the response, and the shared press (scale + veil) would scale the glass's
  // parent (Diseño 2.0), so it keeps its own. Without glass, the shared press response.
  return glass
    ? <Pressable {...touch} style={({ pressed }) => [styles.item, { width }, reduceMotion ? pressedStyle(pressed, reduceMotion) : null]}>{content}</Pressable>
    : <PressFeedback {...touch} variant="control" radius={radius.inner} style={[styles.item, { width }]}>{content}</PressFeedback>;
}

export type MetricPresentationProps={metricDefinitions?:MetricDefinition[];metricBusyId?:string|null;metricsLocked?:boolean};
function MetricCircle({metric,definition,confirmed,date,onRegister,pending,disabled,...circle}:{metric:NutritionDayMetric;definition?:MetricDefinition;confirmed:boolean;date:string;onRegister:(t:HomeRegisterTarget)=>void;pending:boolean;disabled:boolean;glass:boolean;width:number}){
 const covered=isPrivateMetric({name:metric.label,unit:metric.unit},useHomePrivacy());
 const shown=useTweenedNumber(confirmed&&!covered?metric.value:null,300);
 const quick=confirmed&&definition?.quickValue!=null;
 return <RegisterCircle {...circle} detail={!confirmed?'—':covered?'Oculto':shown===null?'Cargar':metricValue(metric,shown)} done={confirmed&&metric.value!==null} icon={homeMetricIcon(metric.systemKey,definition?.icon)} label={metric.label} testID={'home-register-metric-'+metric.id} pending={pending} disabled={disabled} quick={quick}
  ring={<NutritionCalorieRing size={48} reading={{value:shown,target:covered?null:metric.target,partial:false}} testID={'home-register-ring-'+metric.id}/>}
  onPress={()=>onRegister({kind:'metric',metric,date,...(quick?{quick:{portion:definition!.quickValue!,value:metric.value,updatedAt:metric.updatedAt,definitionUpdatedAt:metric.definitionUpdatedAt,date}}:{})})}
  onLongPress={()=>onRegister({kind:'metric',metric,date})}/>;
}
/** Whether the register circles are Liquid Glass here (iOS 26 with transparency allowed): Inicio and the editor's preview agree. */
export function useRegisterGlass() {
  const supported = Platform.OS === 'ios' && isGlassEffectAPIAvailable() && isLiquidGlassAvailable();
  const [reduceTransparency, setReduceTransparency] = useState(true);
  useEffect(() => {
    if (!supported) return;
    let alive = true;
    void AccessibilityInfo.isReduceTransparencyEnabled().then(value => { if (alive) setReduceTransparency(value); }).catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceTransparencyChanged', value => { if (alive) setReduceTransparency(value); });
    return () => { alive = false; subscription.remove(); };
  }, [supported]);
  return supported && !reduceTransparency;
}
export function HomeRegister({ choice = null, date, now, onRegister, onRetry, today,metricDefinitions=[],metricBusyId,metricsLocked=false }: { choice?: HomeMetricChoice | null; date: string; now?: number; onRegister: (target: HomeRegisterTarget) => void; onRetry?: () => void; today: HomeResource<HistoryDay> }&MetricPresentationProps) {
  const glass = useRegisterGlass();
  const window = useWindowDimensions();
  const gutter = useHomeGutter();
  const [width, setWidth] = useState(Math.max(1, window.width - gutter.paddingLeft - gutter.paddingRight));
  // Only a confirmed read of today says what is (not) logged today; anything else stays
  // unknown ("—", no check): a stale or previous-day read never claims a state.
  const day = today.data?.date === date ? today.data : undefined;
  const confirmed = today.status === 'ready' && !!day;
  const loading = !day && today.status === 'loading';
  const metrics = registerMetrics(day, choice);
  // No circles because the read failed is not the same as having no active metrics.
  const failed = day ? day.metrics.status !== 'ok' : today.status === 'unavailable';
  const itemWidth = Math.max(width / 3, brandTokens.space.xxxl * 2 * Math.max(1, window.fontScale));
  return (
    <HomeSection testID="home-register" title="Métricas">
      <View onLayout={event => { const next = event.nativeEvent.layout.width - gutter.paddingLeft - gutter.paddingRight; if (next > 0) setWidth(next); }} style={[styles.row, { marginLeft: -gutter.paddingLeft, marginRight: -gutter.paddingRight }]} testID="home-register-row">
        <ScrollView showsVerticalScrollIndicator={false} accessibilityHint="Deslizá para ver más métricas" contentContainerStyle={[styles.scrollContent, { paddingLeft: gutter.paddingLeft, paddingRight: gutter.paddingRight }]} decelerationRate="fast"
          directionalLockEnabled horizontal nestedScrollEnabled removeClippedSubviews={false} showsHorizontalScrollIndicator={false}
          style={styles.scroll} testID="home-register-scroll">
        {loading
          ? <><RegisterCircle detail={null} done={false} glass={false} icon="activity" label=" " onPress={() => undefined} width={itemWidth} /><RegisterCircle detail={null} done={false} glass={false} icon="activity" label=" " onPress={() => undefined} width={itemWidth} /></>
          : metrics.map(metric => (
            <MetricCircle metric={metric} definition={metricDefinitions.find(d=>d.id===metric.id)} confirmed={confirmed} date={date} onRegister={onRegister} pending={metricBusyId===metric.id} disabled={metricsLocked} glass={glass} key={metric.id} width={itemWidth}/>
          ))}
          <RegisterCircle detail="Métricas" done={false} glass={glass} icon="more" label="Más" onPress={() => onRegister({ kind: 'more' })} testID="home-register-more" width={itemWidth} />
        </ScrollView>
      </View>
      {failed && onRetry ? <BlockError message="No pudimos cargar tus métricas de hoy." onRetry={onRetry} testID="home-register-error" />
        : day && today.status === 'unavailable' ? <StaleNote confirmedAt={today.confirmedAt} now={now} /> : null}
    </HomeSection>
  );
}

const styles = StyleSheet.create({
  badge: { borderRadius: radius.full, bottom: -4, padding: 1, position: 'absolute', right: -4 },
  quickBadge: { alignItems: 'center', borderRadius: radius.full, borderWidth: StyleSheet.hairlineWidth, height: 20, justifyContent: 'center',
    position: 'absolute', right: -4, top: -4, width: 20 },
  circle: { alignItems: 'center', borderRadius: radius.full, height: 48, justifyContent: 'center', width: 48 },
  circleWrap: { height: 48, marginBottom: 2, width: 48 },
  detail: { textAlign: 'center' },
  detailLoading: { alignItems: 'center' },
  item: { alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: spacing.xs },
  label: { fontWeight: '600', textAlign: 'center' },
  // Native glass grows outside its 48 pt circle. Keep its entire expansion inside the
  // scroller's clipping rectangle, including the final Más control.
  row: { alignItems: 'flex-start', flexDirection: 'row', marginTop: -brandTokens.space.md, paddingTop: spacing.xs },
  scroll: { flex: 1 },
  scrollContent: { alignItems: 'flex-start', paddingBottom: spacing.sm, paddingTop: brandTokens.space.lg },
});

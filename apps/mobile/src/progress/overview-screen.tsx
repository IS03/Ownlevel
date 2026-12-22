import { PeriodReading } from './period-reading';
import {destinationRoute} from './progress-destination';
import { useCallback, useMemo, type ReactNode } from 'react';
import { isNutritionDate } from '@/api/nutrition-day';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMobileApi } from '@/api';
import { fetchProgressOverview, progressRequestKey, type MetricValueType, type ProgressDestination, type ProgressOverview } from '@/api/progress';
import { AppIcon, AppText, BlockError, Button, Heading, PressFeedback, Skeleton, SkeletonRows, SkeletonSection, UnavailableState, radius, spacing, useOwnlevelTheme, type AppIconName, LoadedFade } from '@/design-system';
import { haptics } from '@/platform/haptics';
import { MiniChart } from './mini-chart';
import { InsightRow } from './insight-row';
import { MyViews } from './my-views';
import { ProgressScroll } from './progress-scroll';
import { ProgressRow } from './progress-row';
import { useProgressRange } from './progress-range-context';
import { periodHeading } from './progress-range';
import { arrowDelta, formatValue } from './progress-format';
import { useCachedRead } from '@/api/use-cached-read';
import { useNutritionStages } from '@/stages/stages-provider';
import { stagesRowDetail } from './stages-model';
import { ConnectionsSection, useProgressConnections } from './connections-section';
import { connectionsPeriodNames } from './connections-model';

export {destinationRoute,type ProgressRoute} from './progress-destination';

const kg = (v: number) => formatValue(v, null);
const kcal = (v: number) => formatValue(v, null, 'integer');
const known = (points: { value: number | null }[]) => points.filter(p => p.value !== null).length;
/** "Pasos 6.811", not "Pasos 6.811 pasos": the unit is dropped when it only repeats the name. */
const metricValue = (m: { name: string; unit: string | null; valueType: MetricValueType }, v: number | null) =>
  formatValue(v, m.unit && m.unit.toLocaleLowerCase('es-AR') === m.name.toLocaleLowerCase('es-AR') ? null : m.unit, m.valueType);

/** Flat row (E5 style): icon, title, one line of detail, the mini chart and a chevron. */
function AreaRow({ icon, title, detail, chart, divider, onPress, testID }: {
  icon: AppIconName; title: string; detail: string; chart?: ReactNode; divider: boolean; onPress: () => void; testID: string;
}) {
  const { colors } = useOwnlevelTheme();
  return <PressFeedback variant="row" radius={radius.inner} accessibilityRole="button" accessibilityLabel={`${title}. ${detail}`} testID={testID}
    onPress={() => { haptics.selection(); onPress(); }} style={styles.row}>
    {divider ? <View style={[styles.divider, { backgroundColor: colors.border }]} /> : null}
    <AppIcon name={icon} color={colors.textMuted} size={20} />
    <View style={styles.text}>
      <AppText variant="headline">{title}</AppText>
      <AppText muted numeric variant="footnote">{detail}</AppText>
    </View>
    {chart}
    <AppIcon name="chevronRight" color={colors.textMuted} size={15} />
  </PressFeedback>;
}

/** "Tu octubre": what happened inside the period; the comparison only adds its value and an arrow. */
function Areas({ data, open }: { data: ProgressOverview; open: (d: ProgressDestination) => void }) {
  const { compareText } = useProgressRange();
  const sparks = data.sparks;
  const vs = compareText ? `${compareText} ` : '';

  const w = sparks?.weight ?? null;
  const weight = data.body.status === 'unavailable' ? 'No pudimos cargar Cuerpo.'
    : !w ? 'Sin pesos registrados'
    : w.last === null ? `Sin pesos en este período${compareText && w.referenceLast !== null ? ` · ${vs}${kg(w.referenceLast)} kg` : ''}`
    : compareText ? `${kg(w.last)} kg · ${w.referenceLast === null ? `${vs}sin pesos` : `${vs}${kg(w.referenceLast)} · ${arrowDelta(w.last - w.referenceLast, 'kg')}`}`
    : w.first === null || w.first === w.last && w.current.filter(p => p.value !== null).length < 2 ? `${kg(w.last)} kg · un solo registro`
    : `${kg(w.first)} → ${kg(w.last)} kg · ${arrowDelta(w.last - w.first, 'kg')}`;

  const t = data.training.status === 'ok' ? data.training.data : null;
  const sets = t?.comparisons.sets;
  const training = !t ? 'No pudimos cargar Entrenamiento.'
    : compareText && sets ? `${kcal(t.sets)} series · ${sets.previous === null ? `${vs}sin datos` : `${vs}${kcal(sets.previous)} · ${arrowDelta(t.sets - sets.previous, null, 'integer')}`}`
    : `${t.trainingDays} ${t.trainingDays === 1 ? 'día' : 'días'} · ${kcal(t.sets)} series`;

  const n = data.nutrition.status === 'ok' ? data.nutrition.data : null;
  const lowLog = n && n.registeredDays * 2 < n.days ? ` · ${n.registeredDays} de ${n.days} días` : '';
  const nutrition = !n ? 'No pudimos cargar Nutrición.'
    : n.averageKcal === null ? 'Sin días completos con calorías'
    : compareText ? `${kcal(n.averageKcal)} kcal · ${n.calories.previous === null ? `${vs}sin datos` : `${vs}${kcal(n.calories.previous)} · ${arrowDelta(n.averageKcal - n.calories.previous, null, 'integer')}`}${lowLog}`
    : n.averageTargetKcal !== null ? `${kcal(n.averageKcal)} / ${kcal(n.averageTargetKcal)} kcal por día${lowLog}`
    : `${kcal(n.averageKcal)} kcal por día${lowLog}`;

  const m = data.metrics.status === 'ok' ? data.metrics.data.items : null;
  const metrics = !m ? 'No pudimos cargar tus métricas.'
    : !m.length ? 'Sin métricas con datos en este período'
    : compareText ? `${m[0].name} ${metricValue(m[0], m[0].average)} · ${vs}${m[0].comparison.previous === null ? 'sin datos' : metricValue(m[0], m[0].comparison.previous)}`
    : m.map(x => `${x.name} ${metricValue(x, x.average)}`).join(' · ');

  return <View style={styles.section} testID="progress-areas">
    <AreaRow testID="progress-area-body" icon="scale" title="Peso" detail={weight} divider={false} onPress={() => open({ kind: 'body' })}
      chart={w && known(w.current) + known(w.reference ?? []) >= 2 ? <MiniChart testID="progress-spark-weight" mode="level" current={w.current} reference={w.reference} /> : null} />
    <AreaRow testID="progress-area-training" icon="dumbbell" title="Entrenamiento" detail={training} divider onPress={() => open({ kind: 'training' })}
      chart={sparks?.training ? <MiniChart testID="progress-spark-training" mode="bars" current={sparks.training.current} reference={sparks.training.reference} /> : null} />
    <AreaRow testID="progress-area-nutrition" icon="nutrition" title="Nutrición" detail={nutrition} divider onPress={() => open({ kind: 'nutrition' })}
      chart={sparks?.nutrition ? <MiniChart testID="progress-spark-nutrition" mode="bars" current={sparks.nutrition.current} reference={sparks.nutrition.reference} /> : null} />
    <AreaRow testID="progress-area-metrics" icon="activity" title="Métricas" detail={metrics} divider onPress={() => open({ kind: 'metrics', metricId: m?.[0]?.id ?? null })} />
  </View>;
}

/** "Lo destacado": records and exercise progress inside the period; with a comparison, also what changed against it. */
function Highlights({ data, open }: { data: ProgressOverview; open: (d: ProgressDestination) => void }) {
  const { colors } = useOwnlevelTheme();
  const { compareOn, compareText, state, today } = useProgressRange();
  const findings = compareOn ? data.changes : data.changes.filter(f => f.domain === 'training');
  const perf = compareOn && data.training.status === 'ok' && data.training.data.performance.comparable > 0 ? data.training.data.performance : null;
  const rows = [
    ...findings.map(f => ({ key: f.id, icon: (f.domain === 'training' ? 'trophy' : 'progress') as AppIconName, title: f.label, detail: f.description, to: f.destination })),
    ...(!compareOn && data.training.status === 'ok' && data.inPeriod && data.inPeriod.improved > 0 ? [{ key: 'in-period', icon: 'progress' as AppIconName, title: `${data.inPeriod.improved} ${data.inPeriod.improved === 1 ? 'ejercicio subió' : 'ejercicios subieron'} en ${connectionsPeriodNames(state, today).now}`, detail: 'De su primera a su última sesión del período', to: { kind: 'training' } as ProgressDestination }] : []),
    ...(perf ? [{ key: 'performance', icon: 'progress' as AppIconName, title: perf.headline, detail: `Frente a ${compareText}`, to: { kind: 'training' } as ProgressDestination }] : []),
  ];
  return <View style={[styles.section, styles.spaced]} testID="progress-highlights">
    <Heading level={2}>Lo destacado</Heading>
    {rows.length ? rows.map((r, i) => <PressFeedback variant="row" radius={radius.inner} key={r.key} accessibilityRole="button" accessibilityLabel={`${r.title}. ${r.detail}`}
      onPress={() => { haptics.selection(); open(r.to); }} style={styles.row}>
      {i > 0 ? <View style={[styles.divider, { backgroundColor: colors.border }]} /> : null}
      <AppIcon name={r.icon} color={r.icon === 'trophy' ? colors.primary : colors.textMuted} size={20} />
      <View style={styles.text}><AppText variant="headline">{r.title}</AppText><AppText muted numeric variant="footnote">{r.detail}</AppText></View>
      <AppIcon name="chevronRight" color={colors.textMuted} size={15} />
    </PressFeedback>) : <AppText muted>Sin récords ni cambios destacados en este período.</AppText>}
  </View>;
}

function PeriodTitle() {
  const { state, today } = useProgressRange();
  return <Heading level={2}>{periodHeading(state, today)}</Heading>;
}
/** Progreso: the period at a glance (R1/R2). Detail lives one tap away in each row. */
export function ProgressPeriodOverviewScreen() {
  const router = useRouter();
  const { client } = useMobileApi();
  const { colors } = useOwnlevelTheme();
  const { query, compare, today } = useProgressRange();
  // The stage is shown only if you want it: one row, never mixed into the period.
  const stagesDetail = stagesRowDetail(useNutritionStages()?.state.list) ?? 'Tus planes, uno al lado del otro';
  const load = useCallback((c: NonNullable<typeof client>, signal: AbortSignal) => fetchProgressOverview(c, query, signal, compare), [query, compare]);
  const { state: status, data, isPrevious, refresh } = useCachedRead(client, 'overview', progressRequestKey(query, compare), load, { keepPrevious: true });
  const stories = useProgressConnections();
  // The previous stories only stay beside the previous summary of exactly their period. If that summary never loaded, the new one
  // already landed, or a quick second change left each on a different period, they go back to their placeholder.
  const samePrevious = isPrevious && data?.period.start === stories.data?.period.start && data?.period.end === stories.data?.period.end;
  const connections = stories.isPrevious && !samePrevious ? { ...stories, data: undefined, isPrevious: false } : stories;
  // Opened from «Lo que se movió junto» on the portada: the same section, same period and same reads, shown first.
  const focusConnections = useLocalSearchParams<{ focus?: string }>().focus === 'connections';
  const refreshAll = () => { void Promise.all([refresh(), connections.refresh()]); };
  const refreshing = status.status === 'ready' && status.refreshing || connections.state.status === 'ready' && connections.state.refreshing;
  // Every destination shares the period in ProgressRangeProvider.
  const open = (d: ProgressDestination) => {
    const { pathname, extra } = destinationRoute(d);
    router.push({ pathname, params: extra });
  };
  // #519 · From the portada's «Comparar períodos»: the existing A/B sheet, open once on arrival; the parameter is then dropped.
  // The portada proposes its window as A: shown in the sheet, applied only on «Listo»; closing keeps the active A and B.
  const sheetParams = useLocalSearchParams<{ sheet?: string; proposalFrom?: string; proposalTo?: string }>();
  const askedSheet = sheetParams.sheet === 'compare' ? 'compare' as const : null;
  const { proposalFrom, proposalTo } = sheetParams;
  const proposal = useMemo(() => isNutritionDate(proposalFrom) && isNutritionDate(proposalTo) && proposalFrom <= proposalTo && proposalTo <= today ? { start: proposalFrom, end: proposalTo } : null, [proposalFrom, proposalTo, today]);
  const sheetOpened = useCallback(() => router.setParams({ sheet: undefined, proposalFrom: undefined, proposalTo: undefined }), [router]);
  return <ProgressScroll openSheet={askedSheet} sheetProposal={proposal} onSheetOpened={sheetOpened} title="Explorar período" testID="progress-overview" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshAll} tintColor={colors.primary} />}>
    {focusConnections ? <ConnectionsSection resource={connections} /> : null}
    <MyViews />
    <LoadedFade loading={status.status === 'loading' && !data} placeholder={<Skeleton label="Cargando el resumen de este período" testID="overview-loading"><SkeletonSection><SkeletonRows count={3} card /></SkeletonSection><SkeletonRows count={2} /></Skeleton>}>
      {data ? <>
        {status.status !== 'ready' && !isPrevious ? <BlockError message="No se pudo actualizar. Mostramos la última lectura confirmada de este período." onRetry={() => void refresh()} /> : null}
        <PeriodReading active={isPrevious} testID="overview-reading">
          <View style={styles.section}>
            <PeriodTitle />
            <Areas data={data} open={open} />
          </View>
          <Highlights data={data} open={open} />
        </PeriodReading>
        {focusConnections ? null : <ConnectionsSection resource={connections} />}
      </> : <UnavailableState title="No pudimos cargar tu progreso" description="Tus datos siguen seguros. Revisá la conexión e intentá nuevamente."
        action={<Button label="Reintentar" onPress={() => void refresh()} />} />}
    </LoadedFade>
    {/* Beyond this period: the 3-month insight, stages and Qué influye. */}
    <View style={[styles.section, styles.spaced]} testID="progress-more">
      <Heading level={2}>Más para mirar</Heading>
      <InsightRow />
      <ProgressRow testID="progress-stages" label={`Tus etapas. ${stagesDetail}`} onPress={() => router.push('/(tabs)/progress/stages')}>
        <AppIcon name="calendar" color={colors.textMuted} size={20} />
        <View style={styles.text}><AppText variant="headline">Tus etapas</AppText><AppText muted numeric variant="footnote">{stagesDetail}</AppText></View>
      </ProgressRow>
      <ProgressRow testID="progress-muscles" label="Músculos. La última vez de cada grupo" onPress={() => router.push('/(tabs)/progress/muscles')}>
        <AppIcon name="dumbbell" color={colors.textMuted} size={20} />
        <View style={styles.text}><AppText variant="headline">Músculos</AppText><AppText muted variant="footnote">La última vez de cada grupo</AppText></View>
      </ProgressRow>
      <ProgressRow testID="progress-influence" label="Qué influye. Preguntas sobre tus días" onPress={() => router.push('/(tabs)/progress/influence')}>
        <AppIcon name="sparkles" color={colors.textMuted} size={20} />
        <View style={styles.text}><AppText variant="headline">Qué influye</AppText><AppText muted variant="footnote">Preguntas sobre tus días</AppText></View>
      </ProgressRow>
    </View>
  </ProgressScroll>;
}
const styles = StyleSheet.create({
  section: { gap: spacing.xs },
  spaced: { marginTop: spacing.md },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  divider: { position: 'absolute', top: 0, left: 32, right: 0, height: StyleSheet.hairlineWidth },
  text: { flex: 1, gap: 2 },
});

export { ProgressOverviewScreen } from './panorama-screen';

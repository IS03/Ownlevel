import { ScrollHeaderScreen } from '@/navigation/scroll-header-screen';
import { ReturnToProgress } from './return-to-progress';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useMobileApi } from '@/api';
import type { MobileApiClient } from '@/api/client';
import { fetchInsightsEvidence } from '@/api/performance-insights';
import { PullRefreshControl, AppIcon, AppText, Button, Heading, UnavailableState, brandTokens, pressedStyle, spacing, useOwnlevelTheme, useReduceMotion, BlockError, Skeleton, SkeletonBlock, SkeletonRows, SkeletonText } from '@/design-system';
import { useProgressResource } from '@/progress/use-progress-resource';
import { contextRows, evidenceMatch, evidenceNote, evidenceSelectionOf, recordRows, resultOf, sideRows, sideTitle, signalRow } from './evidence-model';
import { FactRow } from './insights-screen';
import { InsightRow } from './insight-row';
import { referenceText, statusArrow, statusText } from './insights-model';
import { evidenceChange, formatExercisePct, loadStep } from './comparison-change';
import { Kicker, MethodLine } from './comparison-parts';
import { insightsReturnHref } from './navigation';
import { useInsightsRouter } from './insights-router';

const Section = ({ title }: { title: string }) => <AppText muted variant="footnote" style={styles.section} accessibilityRole="header">{title}</AppText>;

/**
 * Insights → one exercise of one session: the sets and signals its result rests on, against the reference Insights chose. Read
 * only when it opens, from that exercise's history alone; every number in its own unit, and the record apart from the result.
 */
export function EvidenceScreen() {
  const { client } = useMobileApi();
  const { colors } = useOwnlevelTheme();
  const { fontScale, width } = useWindowDimensions();
  const stacked = fontScale > 1.3 || width < 360;
  const router = useInsightsRouter();
  const params = useLocalSearchParams();
  const selection = evidenceSelectionOf(params);
  // Read as plain strings: nothing is asked for unless the whole selection above is valid, and then they are the same values.
  const session = typeof params.session === 'string' ? params.session.toLowerCase() : '', exercise = typeof params.exercise === 'string' ? params.exercise.toLowerCase() : '';
  const lane = params.lane === 'partial' ? 'partial' : 'strict';
  const key = `performance-insights|evidence|${session}|${exercise}|${lane}`;
  const load = useCallback((c: MobileApiClient, signal: AbortSignal) => fetchInsightsEvidence(c, { session, exercise, lane }, signal), [session, exercise, lane]);
  const { state, data, refresh } = useProgressResource(selection ? client : null, key, load);
  const reduced = useReduceMotion();
  // The measured extrema are visible; the complete sets, records and context stay one tap away.
  const [detail, setDetail] = useState(false);
  const back = () => { if (router.canGoBack()) router.back(); else router.replace(insightsReturnHref(params) ?? '/(tabs)/train/insights'); };
  const backButton = <Button label="Volver a Comparaciones" onPress={back} />;
  const refreshControl = <PullRefreshControl onRefresh={() => refresh()} tintColor={colors.primary} />;
  const scroll = (children: React.ReactNode) => <ScrollHeaderScreen compact title="Ejercicio"><ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} testID="evidence-screen" style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.scroll} refreshControl={selection ? refreshControl : undefined}><ReturnToProgress/>{children}</ScrollView></ScrollHeaderScreen>;

  if (!selection) return scroll(<UnavailableState title="No encontramos esta comparación" description="Volvé a Comparaciones y elegí el ejercicio de nuevo." action={backButton} />);
  if (state.status === 'loading' && !data) return scroll(<Skeleton label="Cargando la comparación" testID="evidence-loading"><View><SkeletonText variant="title2" width="62%" /><SkeletonText variant="footnote" width="40%" /></View><SkeletonBlock height={132} /><SkeletonRows count={3} /></Skeleton>);
  if (!data || data.integrity !== 'valid' || (data.partial && data.partial.integrity !== 'valid')) return scroll(<UnavailableState title="Uy, no pudimos leer tus datos" description="Tranqui: está todo guardado." action={<Button label="Reintentar" onPress={() => void refresh()} />} />);
  const match = evidenceMatch(data, selection);
  // Never another comparison in place of the one tapped: if it changed, Insights reads it again.
  if (match === 'changed' || !data.item) return scroll(<View style={styles.block} testID="evidence-changed">
    <Heading level={2}>Esta comparación cambió</Heading>
    <AppText muted>Tus registros cambiaron desde que abriste Comparaciones. Volvé para ver la lectura actual.</AppText>
    {backButton}
  </View>);
  const { item } = data, result = resultOf(item);
  const { reference, current } = item;
  const note = evidenceNote(item, lane), records = recordRows(item, lane);
  const signals = item.evidence.map(signal => signalRow(signal, item.context?.unit));
  const against = reference ? referenceText(reference.ageDays, reference.date) : null;
  const pct = evidenceChange(item, result);
  const change = pct === null ? null : formatExercisePct(pct);
  const basis = item.context?.unit === 'seconds' ? 'Tiempo' : item.context?.unit === 'reps' ? 'Repeticiones con peso corporal' : 'Repeticiones al mismo peso';
  const step = loadStep(item, item.context?.unit);
  return scroll(<>
    {state.status !== 'ready' ? <BlockError message="No pudimos actualizar. Mostramos la última lectura." onRetry={() => void refresh()} /> : null}
    <View style={styles.block}>
      <Heading level={2}>{item.name || 'Ejercicio'}</Heading>
      <View style={[styles.result, stacked && styles.stacked]}>
        <AppText variant="headline" testID="evidence-result" style={styles.resultLabel} accessibilityLabel={`${statusText(lane, result)}${lane === 'partial' && statusArrow(result) ? ', con contexto parcial' : ''}${against ? `. ${against}` : ''}`}>
          {statusArrow(result) ? `${statusArrow(result)} ` : ''}{statusText(lane, result)}
        </AppText>
        {change !== null ? <View accessible style={!stacked ? styles.resultValue : undefined} accessibilityLabel={`Cambio medido: ${change}. ${basis}`}>
          <AppText variant="title2" numeric testID="evidence-change">{change}</AppText>
          <AppText muted variant="footnote">{basis}</AppText>
        </View> : null}
      </View>
      {match === 'newer' ? <AppText muted variant="footnote" testID="evidence-newer">Hubo cambios en tus registros desde que abriste Comparaciones. La comparación es la misma; estos son los datos de ahora.</AppText> : null}
      {step ? <AppText variant="subheadline" testID="evidence-load-step">{`${step.up ? '↑ Subiste' : '↓ Bajaste'} peso con las mismas repeticiones.`}</AppText> : null}
      {lane === 'partial' ? <MethodLine lanes={['partial']} testID="evidence-partial-limit" /> : null}
    </View>
    {reference ? <View style={styles.series} testID="evidence-series">
      <Kicker>{signals.length ? 'Mejores series comparadas' : 'Sesiones'}</Kicker>
      <View style={[styles.columns, stacked && styles.stacked]}>
        <Endpoint label="Sesión de referencia" value={reference.date ? dayShort(reference.date) : 'Sin fecha'} stacked={stacked} />
        <Endpoint label="Esta sesión" value={current.date ? dayShort(current.date) : 'Sin fecha'} stacked={stacked} />
      </View>
      <View testID="evidence-signals">
        {signals.map(row => <View key={row.key} accessible accessibilityLabel={row.spoken} style={[styles.signal, { borderColor: colors.border }]}>
          <AppText variant="subheadline">{row.arrow ? `${row.arrow}  ` : ''}{row.label}</AppText>
          <View style={[styles.columns, stacked && styles.stacked]}>
            <Endpoint label={stacked ? 'Sesión de referencia' : undefined} value={row.before} stacked={stacked} />
            <Endpoint label={stacked ? 'Esta sesión' : undefined} value={row.now} stacked={stacked} />
          </View>
        </View>)}
      </View>
      {note ? <AppText muted variant="footnote" testID="evidence-note">{note}</AppText> : null}
    </View> : <View style={styles.block} testID="evidence-no-reference">
      {current.date ? <Kicker>{dayShort(current.date)}</Kicker> : null}
      <AppText muted>Sin una sesión compatible para comparar.</AppText>
      {note ? <AppText muted variant="footnote" testID="evidence-note">{note}</AppText> : null}
    </View>}
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: detail }} accessibilityLabel="Detalle de la comparación: todas las series, señales, récords y contexto" testID="evidence-detail-toggle"
      onPress={() => setDetail(current => !current)} style={({ pressed }) => [styles.toggle, { borderColor: colors.border }, pressedStyle(pressed, reduced)]}>
      <View style={styles.flex}>
        <AppText variant="headline">Detalle de la comparación</AppText>
        <AppText muted variant="footnote">Todas las series, qué se comparó, récords y contexto</AppText>
      </View>
      <AppIcon color={colors.textMuted} name={detail ? 'chevronDown' : 'chevronRight'} size={15} />
    </Pressable>
    {detail ? <>
    {/* #518 · All original sets, including the ones the comparison did not use. */}
    <View testID="evidence-current">
      <Section title={sideTitle(current, 'current')} />
      {sideRows(current, item, 'current').map(row => <FactRow key={row.key} label={row.label} value={row.value} detail={row.detail} spoken={row.spoken} />)}
    </View>
    {reference ? <View testID="evidence-reference">
      <Section title={sideTitle(reference, 'reference')} />
      {sideRows(reference, item, 'reference').map(row => <FactRow key={row.key} label={row.label} value={row.value} detail={row.detail} spoken={row.spoken} />)}
    </View> : null}
    <View testID="evidence-records">
      <Section title={lane === 'strict' ? 'Récords en este contexto' : 'Lo más alto con contexto parcial'} />
      {records.length ? records.map(row => <FactRow key={row.key} label={row.label} value={row.value} spoken={row.spoken} />)
        : <AppText muted variant="footnote">Sin valores nuevos más altos en esta sesión.</AppText>}
      <AppText muted variant="caption" style={styles.note}>{lane === 'strict' ? 'Un récord se mide contra todo tu historial en este contexto. No es el resultado de la comparación.' : 'Es lo más alto de lo que registraste así. No es un récord ni el resultado de la comparación.'}</AppText>
    </View>
    <View>
      <Section title="Contexto registrado" />
      {contextRows(item).map(row => <FactRow key={row.key} label={row.label} value={row.value} />)}
    </View>
    </> : null}
    <View>
      <InsightRow label="Abrir esta sesión" spoken="Abrir esta sesión" onPress={() => router.push({ pathname: '/(tabs)/train/history/[id]', params: { id: current.sessionId } })} />
      {reference ? <InsightRow label="Abrir la sesión de referencia" spoken="Abrir la sesión de referencia" onPress={() => router.push({ pathname: '/(tabs)/train/history/[id]', params: { id: reference.sessionId } })} /> : null}
      <InsightRow label="Ver historial de este ejercicio" spoken={`Ver historial de ${item.name || 'este ejercicio'}`} onPress={() => router.push({ pathname: '/(tabs)/train/history/exercise/[id]', params: { id: data.exerciseId } })} />
    </View>
  </>);
}

function Endpoint({ label, value, stacked }: { label?: string; value: string; stacked: boolean }) {
  return <View style={[styles.endpoint, !stacked && styles.half]}>
    {label ? <AppText muted variant="caption">{label}</AppText> : null}
    <AppText numeric variant="headline">{value}</AppText>
  </View>;
}

const styles = StyleSheet.create({
  scroll: { alignSelf: 'center', flexGrow: 1, gap: spacing.lg, maxWidth: 720, padding: brandTokens.layout.screenPadding, paddingTop: spacing.xs, paddingBottom: 120, width: '100%' },
  block: { gap: spacing.sm },
  series: { gap: spacing.xs },
  result: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  resultLabel: { flexShrink: 1 },
  resultValue: { flex: 1 },
  columns: { flexDirection: 'row', gap: spacing.md },
  stacked: { flexDirection: 'column', alignItems: 'stretch', gap: spacing.xs },
  endpoint: { gap: spacing.xs },
  half: { flex: 1 },
  signal: { borderTopWidth: StyleSheet.hairlineWidth, gap: spacing.xs, paddingVertical: spacing.xs },
  section: { paddingTop: spacing.sm, paddingBottom: spacing.xs },
  note: { paddingTop: spacing.xs },
  flex: { flex: 1, flexShrink: 1 },
  toggle: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
});
const dayShort = (date: string) => new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`)).replace('.', '');

import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { useRouter } from 'expo-router';
import type { MobileApiClient } from '@/api/client';
import type { InsightsSummary, OwnFactor } from '@/api/performance-insights';
import { isDeniedRead } from '@/api/resource';
import { AppIcon, AppSheet, AppText, Chip, Heading, ProgressBar, SegmentedControl, brandTokens, pressedStyle, spacing, useOwnlevelTheme, useReduceMotion, BlockError, Skeleton, SkeletonRows, SkeletonSection, InlineUnavailable } from '@/design-system';
import { haptics } from '@/platform/haptics';
import { InsightRow } from './insight-row';
import type { InsightsOrigin } from './navigation';
import { binLabel, factorsOf, measured, ownLabel, phrase, type Horizon } from './own-model';
import { OwnMethod, TramoBars, useOwnPerformance } from './own-parts';

const HORIZONS = [{ value: 'day', label: 'Ese día' }, { value: 'week', label: 'La semana anterior' }] as const;

/**
 * Cómo llegaste por tramos (bocetos/rendimiento-tramos, T1). All routines by default, one with its chip. Each factor in tramos of
 * the person's own values with their performance against «lo tuyo»; the ones without six sessions in every tramo wait together.
 */
export function OwnTramosView({ client, metrics, router, origin, onStatistics, sessionRoutines, onSessions, evaluated, initialRoutine = null }: { client: MobileApiClient | null; metrics: InsightsSummary['metrics']; router: ReturnType<typeof useRouter>; origin: InsightsOrigin; onStatistics: () => void; sessionRoutines: readonly string[]; onSessions: (routine: string) => void; evaluated?: number; initialRoutine?: string | null }) {
  const [routine, setRoutine] = useState<string | null>(initialRoutine?.toLowerCase() ?? null);
  const [horizon, setHorizon] = useState<Horizon>('day');
  const [sheet, setSheet] = useState<'missing' | 'method' | null>(null);
  const { colors } = useOwnlevelTheme();
  const { state, data, refresh } = useOwnPerformance(client, routine);
  // The chips come from the read of all routines, so they do not change when one is chosen.
  const all = useOwnPerformance(client, null, routine !== null);
  if (state.status === 'loading' && !data) return <Skeleton label="Cargando cómo llegaste" testID="own-loading"><SkeletonSection titleWidth="50%"><SkeletonRows count={4} /></SkeletonSection></Skeleton>;
  if (!data) return isDeniedRead(state) ? <InlineUnavailable message="No pudimos traer cómo llegaste." actionLabel="Reintentar" onAction={() => void refresh()} />
    : <BlockError message="No pudimos traer cómo llegaste." onRetry={() => void refresh()} />;
  const routines = (routine ? all.data ?? data : data).routines;
  const total = routines.reduce((sum, row) => sum + row.sessions, 0);
  const routineName = routine ? routines.find(row => row.id === routine)?.name : null;
  const matched = data.routine === routine;
  const { ready, waiting } = factorsOf(data, horizon);
  const count = measured(data);
  const sessions = data.sessions.length;
  const clear = ready.filter(factor => phrase(factor, metrics)?.clear), unclear = ready.filter(factor => !phrase(factor, metrics)?.clear);
  const open = (factor: OwnFactor) => { haptics.selection(); setSheet(null);
    router.push({ pathname: '/(tabs)/train/insights/tramo', params: { ...origin, factor: factor.key, horizon, ...(routine ? { routine } : {}), label: ownLabel(factor, metrics) } }); };
  return <View style={styles.block} testID="own-tramos">
    {state.status !== 'ready' ? <BlockError message="No pudimos actualizar. Mostramos la última lectura." onRetry={() => void refresh()} /> : null}
    <Heading level={2}>{routineName ? `Cómo llegaste en ${routineName}` : 'Cómo llegaste'}</Heading>
    {routines.length > 1 || routine !== null ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} accessibilityLabel="Elegir rutina" accessibilityRole="radiogroup">
      <Chip label={`Todas · ${total}`} accessibilityLabel={`Todas las rutinas, ${total} sesiones`} selected={routine === null} onPress={() => { haptics.selection(); setRoutine(null); }} />
      {routines.map(option => <Chip key={option.id} label={`${option.name ?? 'Rutina'} · ${option.sessions}`} accessibilityLabel={`${option.name ?? 'Rutina'}, ${option.sessions} ${option.sessions === 1 ? 'sesión' : 'sesiones'}`}
        selected={option.id === routine} onPress={() => { haptics.selection(); setRoutine(option.id); }} />)}
    </ScrollView> : null}
    {!matched ? <AppText muted>Sin sesiones de esta rutina en el período de Cómo llegaste.</AppText> : <>
      <View style={styles.summary} testID="own-tramos-summary">
        <View accessible accessibilityLabel={`${count} de ${sessions} sesiones con rendimiento frente a lo tuyo`} style={styles.block}>
          <AppText variant="title1" numeric>{`${count} de ${sessions}`}</AppText>
          <AppText muted variant="footnote" testID="own-tramos-line">Sesiones con rendimiento frente a lo tuyo</AppText>
        </View>
        {sessions > 0 ? <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <ProgressBar accessibilityLabel="Sesiones con rendimiento frente a lo tuyo" value={count} maximumValue={sessions} />
        </View> : null}
        <AppText muted variant="caption" numeric>{`Últimos ${data.window.days} días · Referencia de cada ejercicio basada en hasta ${data.rules.baseSize} veces previas`}</AppText>
        {routine && sessionRoutines.includes(routine) ? <InsightRow label="Ver sesiones de esta rutina" detail="Resultados frente a la vez anterior, cuando están disponibles"
          spoken="Ver sesiones de esta rutina. Resultados frente a la vez anterior, cuando están disponibles" onPress={() => onSessions(routine)} /> : null}
      </View>
      <SegmentedControl accessibilityLabel="Qué mirar: ese día o la semana anterior" value={horizon} options={HORIZONS} onChange={value => { haptics.selection(); setHorizon(value); }} />
      {count === 0 ? <AppText muted>Todavía no hay sesiones con «lo tuyo» armado. Cada ejercicio necesita al menos {data.rules.minBase} veces previas.</AppText> : null}
      {ready.length ? <View testID="own-tramos-ready">
        {clear.map(factor => <FactorRow key={factor.key} factor={factor} count={count} metrics={metrics} onPress={() => open(factor)} />)}
        {/* The rest keep their fixed order under one line, instead of the same «Sin diferencia clara» on every row. */}
        {unclear.length ? <AppText muted variant="footnote" style={clear.length ? styles.kicker : undefined} testID="own-tramos-unclear">
          {clear.length ? 'Sin diferencia clara' : 'Por ahora ningún dato se separa de lo tuyo: tus sesiones rinden parecido en todos los tramos.'}</AppText> : null}
        {unclear.map(factor => <FactorRow key={factor.key} factor={factor} count={count} metrics={metrics} quiet onPress={() => open(factor)} />)}
      </View> : null}
      {waiting.length && count ? <InsightRow label={`Todavía sin datos para comparar · ${waiting.length}`} detail={waiting.map(factor => ownLabel(factor, metrics)).join(', ')}
        spoken={`${waiting.length} datos todavía sin datos para comparar: ${waiting.map(factor => ownLabel(factor, metrics)).join(', ')}. Ver por qué`} onPress={() => { haptics.selection(); setSheet('missing'); }} /> : null}
      <View style={styles.method}>
        <AppText muted variant="footnote" style={styles.flex}>Muestra qué coincidió, no por qué.</AppText>
        <Pressable accessibilityRole="button" hitSlop={12} onPress={() => { haptics.selection(); setSheet('method'); }} testID="own-method-link">
          <AppText variant="footnote" style={{ color: colors.primary, fontWeight: '600' }}>Cómo se calcula</AppText>
        </Pressable>
      </View>
      <InsightRow label="Todas las relaciones" detail={evaluated ? `Las ${evaluated} que evaluamos, también las que no dieron nada` : 'Las que evaluamos, también las que no dieron nada'} spoken="Ver todas las relaciones" onPress={onStatistics} />
      {sheet ? <AppSheet onClose={() => setSheet(null)} closeLabel="Cerrar" testID={sheet === 'missing' ? 'own-missing-sheet' : 'own-method-sheet'} style={{ backgroundColor: colors.background }}>
        <ScrollView contentContainerStyle={styles.sheet}>
          {sheet === 'missing' ? <>
            <AppText variant="title2" accessibilityRole="header">Todavía sin datos para comparar</AppText>
            <AppText muted>Cada tramo necesita {data.rules.minPerBin} sesiones con el dato. Tocá uno para ver qué falta.</AppText>
            <View>{waiting.map(factor => <InsightRow key={factor.key} label={ownLabel(factor, metrics)} value={`${factor.valid} de ${count} con dato`}
              spoken={`${ownLabel(factor, metrics)}: ${factor.valid} de ${count} sesiones con dato. Ver detalle`} onPress={() => open(factor)} />)}</View>
          </> : <>
            <AppText variant="title2" accessibilityRole="header">Cómo se calcula</AppText>
            <OwnMethod tramos />
          </>}
        </ScrollView>
      </AppSheet> : null}
    </>}
  </View>;
}

function FactorRow({ factor, count, metrics, onPress, quiet = false }: { factor: OwnFactor; count: number; metrics: InsightsSummary['metrics']; onPress: () => void; quiet?: boolean }) {
  const { colors } = useOwnlevelTheme();
  const { fontScale, width } = useWindowDimensions();
  const reduced = useReduceMotion();
  const label = ownLabel(factor, metrics), said = phrase(factor, metrics);
  const tramos = factor.bins.map(bin => `${binLabel(factor, bin)}: ${bin.mean === null ? 'sin dato' : `${bin.mean > 0 ? 'más' : bin.mean < 0 ? 'menos' : ''} ${Math.abs(bin.mean).toString().replace('.', ',')} por ciento`}, ${bin.n} sesiones`).join('; ');
  return <Pressable accessibilityRole="button" testID={`own-factor-${factor.key}`} accessibilityLabel={`${label}. ${factor.valid} de ${count} sesiones con dato. ${said ? `${said.text}. ` : ''}Tramos frente a lo tuyo: ${tramos}. Ver detalle`}
    onPress={onPress} style={({ pressed }) => [styles.row, { borderColor: colors.border }, pressedStyle(pressed, reduced)]}>
    <View style={styles.flex}>
      <AppText>{label}</AppText>
      <AppText muted variant="footnote" numeric>{`${factor.valid} de ${count} sesiones con dato`}</AppText>
      {said && !quiet ? <AppText muted={!said.clear} variant="footnote" style={said.clear ? { fontWeight: '600' } : undefined}>{said.text}</AppText> : null}
    </View>
    {fontScale > 1.3 || width < 360 ? null : <TramoBars factor={factor} />}
    <AppIcon color={colors.textMuted} name="chevronRight" size={15} />
  </Pressable>;
}

const styles = StyleSheet.create({
  block: { gap: spacing.sm },
  summary: { gap: spacing.sm, paddingVertical: spacing.sm },
  flex: { flex: 1, flexShrink: 1 },
  chips: { gap: spacing.sm, paddingVertical: 2 },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  kicker: { paddingTop: spacing.lg, paddingBottom: spacing.xs, fontWeight: '600' },
  method: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.md },
  sheet: { gap: spacing.md, padding: brandTokens.layout.screenPadding, paddingBottom: spacing.xxl },
});

import { useCallback, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useMobileApi } from '@/api';
import { exactPeriodRange } from '@/insights/period-model';
import { progressRequestKey } from '@/api/progress';
import type { InfluenceViewDefinition } from '@/api/progress-views';
import { fetchProgressInfluence, influenceDefinitionKey, validInfluenceDefinition, type InfluenceDefinition, type InfluenceReading, type ProgressInfluence } from '@/api/progress-influence';
import { isDeniedRead } from '@/api/resource';
import { AppIcon, AppText, BlockError, Button, Heading, Skeleton, SkeletonRows, SkeletonSection, UnavailableState, spacing, useOwnlevelTheme, type AppIconName } from '@/design-system';
import { ProgressScroll } from './progress-scroll';
import { ProgressRow } from './progress-row';
import { ProgressRangeProvider, useProgressRange } from './progress-range-context';
import { useProgressResource } from './use-progress-resource';
import { CAUTION, LAG_LABELS, OWN_STRENGTH, WEIGHT_WINDOWS, answerText, groupDifference, groupLabels, insufficientText, meanText, questionText, shortAnswer } from './influence-model';
import { INFLUENCE_TEMPLATES } from './influence-catalog';
import { InfluenceCoverage } from './influence-coverage';
import { PinViewSheet } from './pin-view-sheet';

function Detail({ title, detail, icon, onPress, testID }: { title: string; detail?: string; icon: AppIconName; onPress?: () => void; testID?: string }) {
  const { colors } = useOwnlevelTheme();
  return <ProgressRow label={`${title}${detail ? `. ${detail}` : ''}`} onPress={onPress} testID={testID}>
    <AppIcon name={icon} color={colors.textMuted} size={20} /><View style={styles.grow}><AppText variant="headline">{title}</AppText>{detail ? <AppText muted numeric variant="footnote">{detail}</AppText> : null}</View>
  </ProgressRow>;
}
const daysText = (count: number) => `${count} ${count === 1 ? 'día' : 'días'}`;

function Answer({ data }: { data: ProgressInfluence }) {
  const { colors } = useOwnlevelTheme(), { state, setState, today } = useProgressRange();
  const { width, fontScale } = useWindowDimensions();
  const r = data.current;
  const labels = groupLabels(data);
  const stacked = width < 375 || fontScale > 1.3;
  const visibleBars = r.status === 'ok' && r.low.average >= 0 && r.high.average >= 0;
  const difference = groupDifference(data);
  return <View style={styles.section}>
    <Heading level={2}>{r.status === 'ok' ? 'Comparación descriptiva' : 'Datos insuficientes'}</Heading>
    {r.status === 'ok' ? <AppText variant="headline" testID="influence-answer-text">{answerText(data)}</AppText> : null}
    {data.definition.outcome.startsWith('training.') ? <AppText muted variant="footnote">El resultado se suma por día y solo incluye días con entrenamiento.</AppText> : null}
    <View style={styles.section} testID={visibleBars ? 'influence-bars' : undefined}>
      {([r.high, r.low] as const).map((group, i) => {
        const count = daysText(group.days.length);
        const average = 'average' in group ? meanText(group.average, data.measure.outcome) : null;
        return <View key={i} accessible accessibilityLabel={`${labels[i]}. ${count}${average === null ? '' : `. Media ${average}`}`} style={styles.group}>
          <View style={[styles.barLabel, stacked && styles.stacked]}>
            <View style={stacked ? undefined : styles.grow}>
              <AppText variant="headline">{labels[i]}</AppText>
              <AppText muted numeric variant="footnote">{count}</AppText>
            </View>
            {average !== null ? <AppText numeric variant="subheadline">Media {average}</AppText> : null}
          </View>
          {visibleBars && r.status === 'ok' && 'average' in group ? <View style={[styles.track, { backgroundColor: colors.surfaceRaised }]}>
            <View testID={`influence-bar-${i}`} style={{ height: '100%', backgroundColor: colors.primary, opacity: i ? 0.4 : 1,
              width: `${group.average / Math.max(r.high.average, r.low.average, 1e-9) * 100}%` }} />
          </View> : null}
        </View>;
      })}
    </View>
    {difference !== null ? <View style={[styles.description, { borderTopColor: colors.border }]} testID="influence-description">
      <AppText muted variant="footnote">Diferencia del primer grupo respecto del segundo</AppText>
      <AppText numeric variant="title2" testID="influence-evidence">{difference}</AppText>
    </View> : null}
    <InfluenceCoverage reading={data} period={data.period} today={data.today} />
    {r.status === 'insufficient' ? <View style={styles.section} testID="influence-insufficient">
      <AppText muted numeric>{insufficientText(r)}</AppText>
      {state.unit !== '3m' && state.unit !== '6m' && state.unit !== 'year'
        ? <Detail title="Ver 3 meses" detail="Probá otro período" icon="calendar" testID="influence-longer" onPress={() => setState({ ...state, unit: '3m', anchor: today, custom: null })} /> : null}
    </View> : null}
    <AppText muted variant="footnote" testID="influence-caution">{CAUTION}</AppText>
    {data.definition.outcome === 'strength.own' ? <AppText muted variant="footnote">{OWN_STRENGTH}</AppText> : null}
    {data.definition.outcome === 'body.weight_change' ? <AppText muted numeric variant="footnote" testID="influence-weight-windows">{WEIGHT_WINDOWS}</AppText> : null}
  </View>;
}

function CutDescription({ data }: { data: InfluenceReading }) {
  const { cut } = data.definition;
  if (cut === 'yes') return null;
  if (cut === 'median') return <AppText muted variant="footnote">Corte por mediana de los días con ambos datos. Los valores iguales a la mediana quedan en el primer grupo.</AppText>;
  return <AppText muted variant="footnote" testID="influence-manual-cut">Corte manual · {groupLabels(data)[0]}</AppText>;
}
function Reading({ definition, questionKey }: { definition: InfluenceDefinition; questionKey?: string }) {
  const { colors } = useOwnlevelTheme();
  const [pinOpen, setPinOpen] = useState(false), [pinned, setPinned] = useState<string | null>(null);
  const definitionKey = influenceDefinitionKey(definition);
  const { client } = useMobileApi(), { query } = useProgressRange();
  const { state, data, refresh } = useProgressResource(client, `influence|${progressRequestKey(query)}|${influenceDefinitionKey(definition)}`,
    useCallback((c, s) => fetchProgressInfluence(c, query, definition, s), [query, definition]));
  const template = INFLUENCE_TEMPLATES.find(row => row.id === questionKey);
  const title = template?.title ?? (data ? questionText(definition, data.measure.split, data.measure.outcome) : 'Tu pregunta');
  return <ProgressScroll comparisonControls={false} title={title} multilineTitle compactTitle="Qué influye" testID="influence-answer-screen">
    {isDeniedRead(state) ? <UnavailableState title="Necesitás iniciar sesión de nuevo" description="No mostramos tus datos hasta revalidar la sesión." action={<Button label="Reintentar" onPress={() => void refresh()} />} />
    : state.status === 'loading' ? <Skeleton label="Cargando la respuesta" testID="influence-answer-loading"><SkeletonSection titleWidth="60%"><SkeletonRows count={3} /></SkeletonSection></Skeleton> : data ? <>
      {state.status !== 'ready' ? <BlockError message="No se pudo actualizar. Mostramos la última lectura confirmada." onRetry={() => void refresh()} /> : null}
      <AppText muted numeric variant="footnote" testID="influence-answer-period">Período de la pregunta · {exactPeriodRange(data.period)}. Se usan resultados de días cerrados.</AppText>
      <View style={styles.group}>
        <AppText muted>{data.measure.split.label} · {data.measure.outcome.label}</AppText>
        <AppText muted variant="footnote">Fecha del resultado · {LAG_LABELS[definition.lag]}</AppText>
        <CutDescription data={data} />
      </View>
      <Answer data={data} />
      {pinned === definitionKey ? <View style={styles.pinned} testID="influence-pinned"><AppIcon name="check" color={colors.primary} size={20} /><AppText variant="headline" style={{ color: colors.primary }}>Fijada en Mis vistas</AppText></View>
        : <ProgressRow label="Fijar en Mis vistas" testID="influence-pin" onPress={() => setPinOpen(true)}><AppIcon name="pin" color={colors.primary} size={20} /><AppText variant="headline" style={{ flex: 1, color: colors.primary }}>Fijar en Mis vistas</AppText></ProgressRow>}
      {pinOpen ? <PinViewSheet key={definitionKey} label={title} suggestedName={title.slice(0, 60)}
        definition={{ kind: 'influence', measure: definition.outcome, split: definition.split, cut: definition.cut, lag: definition.lag } satisfies InfluenceViewDefinition}
        preview={shortAnswer(data)} onPinned={() => setPinned(definitionKey)} onClose={() => setPinOpen(false)} /> : null}
    </> : <UnavailableState title="No pudimos cargar la respuesta" description="Revisá la conexión e intentá nuevamente." action={<Button label="Reintentar" onPress={() => void refresh()} />} />}
  </ProgressScroll>;
}
/**
 * Opened from «Notamos algo» (`window=3m`): the answer reads the window the insight was computed on, in a period of its
 * own. The shared Progreso period is not touched, so coming back shows exactly what you were exploring. Its period
 * controls show (and change) only this window.
 */
function InsightWindow({ children }: { children: React.ReactNode }) {
  const { state, today } = useProgressRange();
  const [initial] = useState(() => ({ ...state, unit: '3m' as const, anchor: today, custom: null }));
  return <ProgressRangeProvider initialToday={today} initialState={initial}>{children}</ProgressRangeProvider>;
}
export function InfluenceAnswerScreen() {
  const params = useLocalSearchParams<{ split?: string; cut?: string; lag?: string; outcome?: string; key?: string; template?: string; window?: string }>();
  const definition = { split: params.split, cut: params.cut, lag: Number(params.lag), outcome: params.outcome } as InfluenceDefinition;
  if (typeof definition.split !== 'string' || typeof definition.cut !== 'string' || typeof definition.outcome !== 'string' || !['0', '1', '2'].includes(params.lag ?? '') || !validInfluenceDefinition(definition))
    return <ProgressScroll comparisonControls={false} title="Tu pregunta" testID="influence-answer-screen"><AppText muted>Esta pregunta no es válida. Volvé a armarla.</AppText></ProgressScroll>;
  const reading = <Reading definition={definition} questionKey={params.key ?? params.template} />;
  return params.window === '3m' ? <InsightWindow>{reading}</InsightWindow> : reading;
}
const styles = StyleSheet.create({
  section: { gap: spacing.md },
  group: { gap: spacing.xs },
  description: { gap: spacing.xs, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  grow: { flex: 1 },
  barLabel: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  stacked: { flexDirection: 'column', alignItems: 'flex-start' },
  track: { height: spacing.sm, borderRadius: spacing.sm, overflow: 'hidden' },
  pinned: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 50 },
});

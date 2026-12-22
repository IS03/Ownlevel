import { ChartBar } from './chart-marks';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CONNECTION_KEYS, type ConnectionKey, type ConnectionStory, type ConnectionWeek } from '@/api/progress-connections';
import { AppIcon, AppText, BlockError, Button, PressFeedback, Skeleton, SkeletonRows, SkeletonSection, UnavailableState, radius, spacing, useOwnlevelTheme } from '@/design-system';
import { haptics } from '@/platform/haptics';
import { CONNECTION_NAMES, connectionDelta, connectionMissingText, connectionTitle, connectionsPeriodNames, connectionsPeriodText, spokenDelta } from './connections-model';
import { figuresFitInRow, useMeasuredWidth } from './figure-layout';
import { useProgressConnections } from './connections-section';
import { formatValue } from './progress-format';
import { shortRange } from './progress-range';
import { useProgressRange } from './progress-range-context';
import { ProgressScroll } from './progress-scroll';

const BARS = 120;
const FOOD_NAME: Record<ConnectionKey, string> = { protein_strength: 'Proteína', carbs_strength: 'Carbos', carbs_energy: 'Carbos', kcal_weight: 'Calorías' };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const foodText = (value: number | null, unit: 'g' | 'kcal') => unit === 'kcal' ? formatValue(value, null, 'integer') : formatValue(value, 'g', 'integer');

/**
 * The two facts: what it is, the value now and, under it, the previous period's value and the change. Side by side only
 * while both values fit whole in the measured width; otherwise (or with large text) one under the other. Labels such as
 * an exercise name are never cut.
 */
function Facts({ story }: { story: ConnectionStory }) {
  const { colors } = useOwnlevelTheme();
  const { state, today } = useProgressRange();
  const { width, fontScale, onLayout } = useMeasuredWidth();
  const { before } = connectionsPeriodNames(state, today);
  const f = story.food, o = story.outcome;
  const was = (value: number | null, text: string, delta: string) => value === null ? `${cap(before)}: sin dato` : `${cap(before)}: ${text} · ${delta}`;
  const said = (value: number | null, text: string, delta: string) => value === null ? `${cap(before)}: sin dato` : `${cap(before)}: ${text}, ${delta}`;
  const food = { label: `${FOOD_NAME[story.key]} por día`, value: foodText(f.current, f.unit),
    caption: was(f.previous, foodText(f.previous, f.unit), connectionDelta(f.current, f.previous, f.unit)),
    spoken: said(f.previous, formatValue(f.previous, f.unit, 'integer'), spokenDelta(f.current, f.previous, f.unit)) };
  const result = o.kind === 'strength'
    ? story.key === 'protein_strength'
      ? { label: 'Ejercicios que subieron', value: o.improved === null || o.comparable === null ? 'Sin dato' : `${o.improved} de ${o.comparable}`, caption: `Frente a ${before}, de los que repetiste` }
      : { label: o.top ? `${o.top.name}, 1RM estimado` : '1RM estimado', value: formatValue(o.top?.currentE1rm ?? null, 'kg'),
        caption: o.top ? was(o.top.previousE1rm, formatValue(o.top.previousE1rm, 'kg'), connectionDelta(o.top.currentE1rm, o.top.previousE1rm, 'kg')) : 'Sin dato',
        spoken: o.top ? said(o.top.previousE1rm, formatValue(o.top.previousE1rm, 'kg'), spokenDelta(o.top.currentE1rm, o.top.previousE1rm, 'kg')) : 'Sin dato' }
    : o.kind === 'energy'
      ? { label: 'Energía al terminar', value: o.current === null ? 'Sin dato' : `${formatValue(o.current, null)} de 5`,
        caption: was(o.previous, formatValue(o.previous, null), connectionDelta(o.current, o.previous, null)),
        spoken: said(o.previous, formatValue(o.previous, null), spokenDelta(o.current, o.previous, null)) }
      : { label: 'Peso, tendencia', value: formatValue(o.current, 'kg'), caption: was(o.previous, formatValue(o.previous, 'kg'), connectionDelta(o.current, o.previous, 'kg')),
        spoken: said(o.previous, formatValue(o.previous, 'kg'), spokenDelta(o.current, o.previous, 'kg')) };
  const stacked = !figuresFitInRow({ texts: [food.value, result.value], width, fontScale, variant: 'title1' });
  return <View style={[styles.facts, stacked && styles.stackedFacts]} testID="connection-facts" onLayout={onLayout}>
    {[food, result].map((x: { label: string; value: string; caption: string; spoken?: string }, i) => <View key={i} accessible
      accessibilityLabel={`${x.label}: ${x.value}. ${x.spoken ?? x.caption}`} testID={`connection-fact-${i}`}
      style={[styles.fact, i > 0 && [stacked ? styles.factBelow : styles.factRight, { borderColor: colors.border }]]}>
      <AppText muted variant="footnote">{x.label}</AppText>
      <AppText numeric variant="title1">{x.value}</AppText>
      <AppText muted numeric variant="footnote">{x.caption}</AppText>
    </View>)}
  </View>;
}

/**
 * Food per day, week by week: this period in champagne, the previous one in grey beside it (brand: single series +
 * previous period in grey). Bars start at zero; a week without meals is a gap, never a zero bar.
 */
function WeeklyFood({ story }: { story: ConnectionStory }) {
  const { colors } = useOwnlevelTheme();
  const { state, today } = useProgressRange();
  const names = connectionsPeriodNames(state, today);
  const known = [...story.weeks, ...story.weeksPrevious].map(w => w.food).filter((v): v is number => v !== null);
  const high = Math.max(1, ...known);
  const few = story.weeks.length <= 6;
  const label = (w: ConnectionWeek, i: number) => few || i === 0 || i === story.weeks.length - 1 ? shortRange(w, today) : '';
  const bar = (w: ConnectionWeek | undefined, tone: 'now' | 'before') => !w || w.food === null
    ? <View style={styles.barSlot} />
    : <View style={[styles.barSlot, { justifyContent: 'flex-end' }]}>
      <ChartBar height={w.food === 0 ? 1 : Math.max(2, (BARS * w.food) / high)} zero={w.food === 0} color={tone === 'now' ? colors.primary : colors.textMuted} style={{ opacity: tone === 'now' ? 1 : 0.35 }} />
    </View>;
  return <View style={styles.block} testID="connection-weekly-food">
    <View style={styles.chartHead}>
      <AppText variant="headline">{FOOD_NAME[story.key]} por día, semana a semana</AppText>
      <View style={styles.legend} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[styles.swatch, { backgroundColor: colors.primary }]} /><AppText muted variant="caption">{names.now}</AppText>
        <View style={[styles.swatch, { backgroundColor: colors.textMuted, opacity: 0.35 }]} /><AppText muted variant="caption">{names.before}</AppText>
      </View>
    </View>
    <View style={styles.bars}>
      {story.weeks.map((w, i) => {
        const before = story.weeksPrevious[i];
        const spoken = `${shortRange(w, today)}: ${w.food === null ? 'sin comidas registradas' : `${foodText(w.food, story.food.unit)} por día`}${before ? `, ${names.before} ${before.food === null ? 'sin dato' : foodText(before.food, story.food.unit)}` : ''}. ${w.days ?? 0} de ${w.eligible} días con comidas.`;
        return <View key={w.start} style={styles.week} accessible accessibilityLabel={spoken} testID={`connection-week-${w.start}`}>
          {few ? <AppText numeric variant="caption" style={styles.center}>{w.food === null ? '—' : foodText(w.food, story.food.unit)}</AppText> : null}
          <View style={styles.pair}>{bar(before, 'before')}{bar(w, 'now')}</View>
          <AppText muted numeric variant="caption" style={styles.center} numberOfLines={1}>{label(w, i)}</AppText>
          {few && (!w.eligible || (w.days ?? 0) < w.eligible) ? <AppText muted numeric variant="caption" style={styles.center}>{w.eligible ? `${w.days ?? 0} de ${w.eligible} días` : 'en curso'}</AppText> : null}
        </View>;
      })}
    </View>
  </View>;
}

function Exercises({ story }: { story: Extract<ConnectionStory, { exercises: unknown }> }) {
  const { colors } = useOwnlevelTheme();
  const router = useRouter();
  if (!story.exercises.length) return null;
  return <View style={styles.block} testID="connection-exercises">
    <AppText variant="headline">Ejercicios que repetiste en los dos períodos</AppText>
    <AppText muted variant="footnote">1RM estimado de tu mejor sesión en cada uno</AppText>
    {/* The whole name on its own line (free text, often long), the values under it: nothing is cut at any width or text size. */}
    <View>{story.exercises.map((e, i) => <PressFeedback variant="row" radius={radius.inner} key={e.exerciseId} accessibilityRole="button" testID={`connection-exercise-${e.exerciseId}`}
      accessibilityLabel={`${e.name}. Antes ${formatValue(e.previousE1rm, 'kg')}, ahora ${formatValue(e.currentE1rm, 'kg')}, ${spokenDelta(e.currentE1rm, e.previousE1rm, 'kg')}, estimado.`}
      accessibilityHint="Abre las medidas de este ejercicio"
      onPress={() => { haptics.selection(); router.push({ pathname: '/(tabs)/progress/trends/exercise/[id]', params: { id: e.exerciseId } }); }}
      style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
      <View style={styles.exercise}>
        <AppText>{e.name}</AppText>
        <View style={styles.values}>
          <AppText muted numeric variant="footnote">{formatValue(e.previousE1rm, null)} → {formatValue(e.currentE1rm, 'kg')}</AppText>
          <AppText numeric variant="footnote">{connectionDelta(e.currentE1rm, e.previousE1rm, 'kg')}</AppText>
        </View>
      </View>
      <AppIcon name="chevronRight" color={colors.textMuted} size={15} />
    </PressFeedback>)}</View>
  </View>;
}

function WeightWeeks({ story }: { story: Extract<ConnectionStory, { key: 'kcal_weight' }> }) {
  const { colors } = useOwnlevelTheme();
  const { today } = useProgressRange();
  return <View style={styles.block} testID="connection-weight-weeks">
    <AppText variant="headline">Peso, tendencia por semana</AppText>
    <View>{story.weightWeeks.map((w, i) => <View key={w.start} accessible accessibilityLabel={`Semana ${shortRange(w, today)}: ${w.trend === null ? 'sin pesaje' : formatValue(w.trend, 'kg')}`}
      style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
      <AppText style={styles.grow}>Semana {shortRange(w, today)}</AppText>
      {w.trend === null ? <AppText muted variant="footnote">Sin pesaje</AppText> : <AppText numeric variant="headline">{formatValue(w.trend, 'kg')}</AppText>}
    </View>)}</View>
  </View>;
}

function EnergySessions({ story }: { story: Extract<ConnectionStory, { key: 'carbs_energy' }> }) {
  const { state, today } = useProgressRange();
  const s = story.outcome.sessions;
  return <AppText muted variant="footnote">La energía es el promedio de {s.current ?? 0} entrenamientos con la energía cargada (en {connectionsPeriodNames(state, today).before}, {s.previous ?? 0}).</AppText>;
}

/** C2/C3 · one story in detail. Same period and the same previous-equivalent B as the section in "Tu octubre". */
export function ConnectionDetailScreen() {
  const router = useRouter();
  const { colors } = useOwnlevelTheme();
  const { state, today } = useProgressRange();
  const params = useLocalSearchParams<{ key?: string }>();
  const key = (CONNECTION_KEYS as readonly string[]).includes(params.key ?? '') ? params.key as ConnectionKey : null;
  const { state: status, data, refresh } = useProgressConnections();
  const story = key ? data?.stories.find(s => s.key === key) ?? null : null;
  const title = key ? CONNECTION_NAMES[key] : 'Lo que se movió junto';
  // Qué influye reads strength against «lo tuyo» and the weight change of the next week; energy is not an outcome there yet.
  const influence = story && (story.key === 'protein_strength' || story.key === 'carbs_strength')
    ? { params: { split: story.food.key, cut: 'median', lag: '1', outcome: 'strength.own' }, label: 'fuerza al día siguiente', spoken: 'rendiste más frente a lo tuyo al día siguiente' }
    : story?.key === 'kcal_weight' ? { params: { split: story.food.key, cut: 'median', lag: '0', outcome: 'body.weight_change' }, label: 'peso en la semana siguiente', spoken: 'cambió más tu peso en la semana siguiente' } : null;
  return <ProgressScroll title={title} testID="connection-detail-screen"
    refreshControl={<RefreshControl refreshing={status.status === 'ready' && status.refreshing} onRefresh={() => void refresh()} tintColor={colors.primary} />}>
    {!key ? <UnavailableState title="No encontramos esta historia" description="Volvé a Progreso y elegila de nuevo." />
      : status.status === 'loading' ? <Skeleton label="Cargando esta historia" testID="connection-detail-loading"><SkeletonSection titleWidth="70%"><SkeletonRows count={3} /></SkeletonSection></Skeleton>
      : !data || !story ? <UnavailableState title="No pudimos cargar esta historia" description="Tus datos siguen seguros. Revisá la conexión e intentá nuevamente."
        action={<Button label="Reintentar" onPress={() => void refresh()} />} />
      : <>
        {status.status !== 'ready' ? <BlockError message="No pudimos actualizar. Mostramos los últimos datos de este período." onRetry={() => void refresh()} /> : null}
        {story.status === 'ready' ? <>
          <View style={styles.lead}>
            <AppText variant="title2">{connectionTitle(story)}</AppText>
            <AppText muted variant="footnote">{connectionsPeriodText(state, today)}</AppText>
          </View>
          <Facts story={story} />
          <WeeklyFood story={story} />
          {'exercises' in story ? <Exercises story={story} /> : null}
          {story.key === 'kcal_weight' ? <WeightWeeks story={story} /> : null}
          {story.key === 'carbs_energy' ? <EnergySessions story={story} /> : null}
        </> : story.status === 'insufficient' && story.missing ? <View style={styles.block} testID="connection-detail-missing">
          <AppText variant="headline">Todavía no alcanza</AppText>
          <AppText muted>{connectionMissingText(story.missing, state.unit)}</AppText>
        </View> : <BlockError message={`No pudimos cargar ${title.toLocaleLowerCase('es-AR')}.`} onRetry={() => void refresh()} />}
        <View style={styles.block}>
          <AppText muted variant="footnote">Pasaron al mismo tiempo: no quiere decir que una cosa cause la otra.</AppText>
          {influence ? <PressFeedback variant="text" accessibilityRole="button" testID="connection-influence" style={styles.link}
            accessibilityLabel={`Mirar en Qué influye si los días con más ${FOOD_NAME[story.key].toLocaleLowerCase('es-AR')} ${influence.spoken}`}
            onPress={() => { haptics.selection(); router.push({ pathname: '/(tabs)/progress/influence/answer', params: influence.params }); }}>
            <AppText variant="headline" style={{ color: colors.primary }}>Mirar en Qué influye: {influence.label} →</AppText>
          </PressFeedback> : null}
        </View>
      </>}
  </ProgressScroll>;
}

const styles = StyleSheet.create({
  lead: { gap: spacing.xs },
  facts: { flexDirection: 'row', gap: spacing.md },
  stackedFacts: { flexDirection: 'column' },
  fact: { flex: 1, gap: spacing.xs },
  factRight: { borderLeftWidth: StyleSheet.hairlineWidth, paddingLeft: spacing.md },
  factBelow: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md },
  block: { gap: spacing.sm, marginTop: spacing.md },
  chartHead: { gap: spacing.xs },
  legend: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  swatch: { width: 8, height: 8, borderRadius: 2 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  week: { flex: 1, gap: spacing.xs },
  pair: { flexDirection: 'row', gap: 3, height: BARS, alignItems: 'flex-end' },
  barSlot: { flex: 1, height: BARS },
  center: { textAlign: 'center' },
  row: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  grow: { flex: 1 },
  exercise: { flex: 1, gap: spacing.xs },
  values: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md },
  link: { minHeight: 44, justifyContent: 'center' },
});

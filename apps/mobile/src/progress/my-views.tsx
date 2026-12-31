import { ChartBar } from './chart-marks';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMobileApi } from '@/api';
import type { MobileApiClient } from '@/api/client';
import { fetchProgressViews, influenceDefinitionOf, isInfluenceView, PROGRESS_VIEWS_MAX, type ExploreViewDefinition, type ProgressViewsRead } from '@/api/progress-views';
import { progressRequestKey, type ProgressQuery } from '@/api/progress';
import { isDeniedRead } from '@/api/resource';
import { DrawIn, AppIcon, AppText, BlockError, Heading, InlineUnavailable, PressFeedback, SkeletonBlock, brandTokens, radius, spacing, useOwnlevelTheme, PreviousReading, Skeleton } from '@/design-system';
import { haptics } from '@/platform/haptics';
import { aggregationText } from './explore-model';
import { valueText } from './explore-screen';
import { groupDifference, shortAnswer } from './influence-model';
import { MiniChart } from './mini-chart';
import { progressStateForRange } from './progress-range';
import { useProgressRange } from './progress-range-context';
import { useProgressResource } from './use-progress-resource';
import { figuresFitInRow, useMeasuredWidth } from './figure-layout';

/** Opens Explorar with a saved query, so a view can be read in full or changed. */
export function exploreParams(d: ExploreViewDefinition): Record<string, string> {
  return { measure: d.measure, ...(d.breakdown ? { breakdown: d.breakdown } : {}), ...(d.days ? { days: d.days } : {}), ...(d.series ? { series: '1' } : {}) };
}

/** One piece of the bento: a solid card (never glass), the whole of it pressable. `wide`, the first view, has the chart beside its figure. */
function Tile({ view, onPress, wide }: { view: ProgressViewsRead['views'][number]; onPress: () => void; wide: boolean }) {
  const { colors } = useOwnlevelTheme();
  const tile = [styles.tile, { backgroundColor: colors.surface }];
  const r = view.result;
  if (r.status === 'unavailable') return <PressFeedback variant="card" radius={radius.card} accessibilityRole="button" accessibilityLabel={`${view.name}. No disponible`} onPress={onPress}
    testID={`my-view-${view.id}`} style={tile}>
    <AppText muted variant="footnote">{view.name}</AppText>
    <AppText variant="headline">No disponible</AppText>
    <AppText muted variant="footnote">{r.reason === 'invalid_definition' ? 'Esta medida ya no existe. Podés sacarla en Editar.' : 'No pudimos cargarla.'}</AppText>
  </PressFeedback>;
  if (r.kind === 'influence') {
    const data = r.data;
    const difference = groupDifference(data);
    const summary = shortAnswer(data);
    return <PressFeedback variant="card" radius={radius.card} accessibilityRole="button" accessibilityLabel={`${view.name}. ${difference ? `${difference}. ` : ''}${summary}`} accessibilityHint="Abre la respuesta en Qué influye" onPress={onPress}
      testID={`my-view-${view.id}`} style={tile}>
      <AppText muted variant="footnote">{view.name}</AppText>
      {difference ? <AppText numeric variant="title2">{difference}</AppText> : null}
      <AppText muted numeric variant="footnote">{summary}</AppText>
    </PressFeedback>;
  }
  const e = r.data, c = e.current;
  const dots = e.measure.aggregation === 'latest' || e.measure.aggregation === 'best';
  const top = e.breakdown ? [...c.groups].filter(g => g.value !== null).sort((a, b) => (b.value ?? 0) - (a.value ?? 0))[0] : undefined;
  const value = c.value === null ? '—' : valueText(e, c.value);
  const partial = c.value !== null && !!c.missing;
  const topText = top ? `${top.label} · ${valueText(e, top.value, e.breakdown === 'weekday' && e.measure.aggregation === 'sum')}` : null;
  const chart = c.series && !e.breakdown ? <MiniChart current={c.series} reference={e.reference?.series ?? null} mode={dots ? 'level' : 'bars'} /> : null;
  return <PressFeedback variant="card" radius={radius.card} accessibilityRole="button" accessibilityLabel={`${view.name}: ${value}${partial ? ', parcial' : ''}${topText ? `. El más alto, ${topText}` : ''}`} accessibilityHint="Abre la vista en Explorar" onPress={onPress}
    testID={`my-view-${view.id}`} style={tile}>
    <AppText muted variant="footnote">{view.name}{partial ? ' · parcial' : ''}</AppText>
    {wide ? <View style={styles.lead}><AppText numeric variant="title1" style={styles.figure}>{value}</AppText>{chart}</View> : <AppText numeric variant="title2">{value}</AppText>}
    {chart ? wide ? null : chart
      : top ? <View style={styles.breakdown}>
        <BreakdownBars groups={c.groups} top={top.key} ordered={ORDERED.has(e.breakdown!)} />
        <AppText muted variant="footnote" style={styles.grow}>{top.label}</AppText>
      </View>
      : <AppText muted variant="footnote">{aggregationText(e)}</AppText>}
  </PressFeedback>;
}

/** Breakdowns with their own order (days, meal moments, time bands) keep it; the rest go from most to least. */
const ORDERED = new Set(['weekday', 'meal_moment', 'time_band']);
/** A name, its figure and one line, with the padding: what the skeleton keeps too. */
const TILE_H = 110;
const BAR_W = 56, BAR_H = 22;
/** Decorative: one bar per group from zero, the highest in champagne (like Explorar); the label beside it names it. */
function BreakdownBars({ groups, top, ordered }: { groups: { key: string; value: number | null }[]; top: string; ordered: boolean }) {
  const { colors } = useOwnlevelTheme();
  const shown = (ordered ? groups : [...groups].sort((a, b) => (b.value ?? -1) - (a.value ?? -1))).slice(0, 8);
  const high = Math.max(0, ...shown.map(g => g.value ?? 0));
  if (!high) return null;
  const width = Math.max(2, (BAR_W - 2 * (shown.length - 1)) / shown.length);
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.bars}>
    <DrawIn id={shown.map(g => g.key).join()} from="base" style={styles.barsDrawing}>
    {shown.map(g => <View key={g.key} style={{ width, height: BAR_H, justifyContent: 'flex-end' }}>
      {g.value !== null && g.value > 0 ? <ChartBar compact height={Math.max(2, (g.value / high) * BAR_H)} color={colors.primary} style={{ opacity: g.key === top ? 1 : 0.35 }} /> : null}
    </View>)}
    </DrawIn>
  </View>;
}

/** The big figure each tile shows, as written, so the grid can tell whether two fit side by side. */
function tileFigure(view: ProgressViewsRead['views'][number]): string {
  const r = view.result;
  if (r.status === 'unavailable') return ''; // a headline, not the big figure
  if (r.kind === 'influence') return groupDifference(r.data) ?? '';
  return r.data.current.value === null ? '—' : valueText(r.data, r.data.current.value);
}

/** S1 · Mis vistas, on top of Progreso: saved queries in the shared period. Empty is useful and neutral. */
export function MyViews({ standalone = false, portadaQuery }: { standalone?: boolean; portadaQuery?: ProgressQuery }) {
  const { client } = useMobileApi();
  const range = useProgressRange();
  const query = portadaQuery ?? range.query, compare = portadaQuery ? null : range.compare;
  const resource = useMyViewsRead(client, query, compare);
  return <MyViewsContent standalone={standalone} portadaQuery={portadaQuery} resource={resource} />;
}

export function useMyViewsRead(client: MobileApiClient | null, query: ProgressQuery, compare: Parameters<typeof fetchProgressViews>[3] = null) {
  const load = useCallback((c: NonNullable<typeof client>, s: AbortSignal) => fetchProgressViews(c, query, s, compare), [query, compare]);
  return useProgressResource(client, `views|${progressRequestKey(query, compare)}`, load, { keepPrevious: true, previousScope: 'views' });
}

export function MyViewsContent({ standalone = false, portadaQuery, resource }: { standalone?: boolean; portadaQuery?: ProgressQuery; resource: ReturnType<typeof useMyViewsRead> }) {
  const router = useRouter();
  const { colors } = useOwnlevelTheme();
  const range = useProgressRange();
  const { state, data, isPrevious, refresh } = resource;
  const inheritPortadaRange = () => {
    if (!portadaQuery?.from || !portadaQuery.to) return;
    const next = progressStateForRange(portadaQuery.from, portadaQuery.to, range.state, range.today);
    if (next) range.setState({ ...next, compare: { kind: 'none' } });
  };
  const explore = (params: Record<string, string> = {}) => { haptics.selection(); inheritPortadaRange(); router.push({ pathname: '/(tabs)/progress/explore', params }); };
  const views = data?.views ?? [];
  const { width, fontScale, onLayout } = useMeasuredWidth();
  // Two per row only while every figure fits whole; with large text or long figures, one per row. Never a smaller number.
  // The first view is always full width, so only the rest have to fit, inside their own padding.
  const single = !figuresFitInRow({ texts: views.slice(1).map(tileFigure), width: width - 4 * brandTokens.layout.cardPadding, fontScale, variant: 'title2', gap: spacing.md, columns: 2 });
  const large = fontScale > 1.3;
  return <View style={styles.section} testID="my-views" onLayout={onLayout}>
    <View style={[styles.header, standalone && {justifyContent: 'flex-end'}]}>
      {!standalone ? <Heading level={2}>Mis vistas</Heading> : null}
      {views.length ? <PressFeedback variant="text" accessibilityRole="button" accessibilityLabel="Editar Mis vistas" onPress={() => { haptics.selection(); router.push('/(tabs)/progress/views'); }} testID="my-views-edit" style={styles.edit}>
        <AppText variant="headline" style={{ color: colors.primary }}>Editar</AppText>
      </PressFeedback> : null}
    </View>
    {state.status !== 'ready' && data && !isPrevious ? <BlockError
      message="Mostramos tus últimas vistas confirmadas." onRetry={() => void refresh()} /> : null}
    {state.status === 'loading' && !data ? <Skeleton label="Cargando tus vistas" style={styles.grid} testID="my-views-skeleton">
      {Array.from({ length: large ? 1 : 3 }, (_, index) => <SkeletonBlock key={index} height={TILE_H} style={{ ...(index === 0 ? styles.single : styles.cell), borderRadius: radius.card }} />)}
    </Skeleton>
      : !data ? isDeniedRead(state) ? <InlineUnavailable actionLabel="Reintentar" message="No pudimos cargar tus vistas." onAction={() => void refresh()} />
        : <BlockError message="No pudimos cargar tus vistas." onRetry={() => void refresh()} />
      : views.length ? <PreviousReading active={isPrevious} style={styles.grid} testID="my-views-grid">{views.map((v, index) => <View key={v.id} style={single || index === 0 ? styles.single : styles.cell} testID={`my-view-cell-${v.id}`}>
        <Tile view={v} wide={index === 0 && !large} onPress={() => {
          if (isInfluenceView(v.definition)) {
            haptics.selection(); inheritPortadaRange(); const definition = influenceDefinitionOf(v.definition);
            router.push({ pathname: '/(tabs)/progress/influence/answer', params: { ...definition, lag: String(definition.lag) } });
          } else explore({ ...exploreParams(v.definition), view: v.name });
        }} />
      </View>)}</PreviousReading>
      : <AppText muted testID="my-views-empty">Fijá acá lo que más mirás: armalo en Explorar y tocá “Fijar en Mis vistas”.</AppText>}
    {data && views.length < PROGRESS_VIEWS_MAX ? <PressFeedback variant="row" radius={radius.inner} accessibilityRole="button" onPress={() => explore()} testID="my-views-new" style={styles.add}>
      <AppIcon name="plus" color={colors.primary} size={17} />
      <AppText variant="headline" style={{ color: colors.primary }}>{views.length ? 'Nueva vista' : 'Explorar tus datos'}</AppText>
    </PressFeedback> : null}
  </View>;
}
const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  // Two per row; a last one on its own takes the whole row instead of leaving a hole.
  cell: { flexBasis: '45%', flexGrow: 1 },
  single: { width: '100%' },
  edit: { minHeight: 44, minWidth: 44, justifyContent: 'flex-end', alignItems: 'flex-end' },
  tile: { gap: 4, minHeight: TILE_H, flexGrow: 1, padding: brandTokens.layout.cardPadding, borderRadius: radius.card },
  lead: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: spacing.md },
  figure: { flexShrink: 1 },
  breakdown: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  bars: { width: BAR_W, height: BAR_H }, barsDrawing: { flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  grow: { flex: 1 },
  add: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
});
